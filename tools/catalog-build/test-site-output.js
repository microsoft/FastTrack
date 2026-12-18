import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { ensureCatalog } from './ensure-catalog.js';
import { renderDownloadPage, renderFeed, renderMarkdown, renderResourcePage, renderSitemap } from './site-pages.js';

// Guards the static resource pages (escaping, status handling, sitemap/feed) and the
// landing-page behaviors that must not regress (archived hidden, no hard-coded counts).

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const indexSource = readFileSync(join(toolDirectory, '..', '..', 'index.html'), 'utf8');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const base = {
  slug: 'demo', title: 'Demo <script>alert(1)</script>', type: 'script', category: 'PowerShell',
  summary: 'A "quoted" & <b>bold</b> summary', tags: ['a<b'], artifact: 'ps1', status: 'active',
  author: ['Microsoft FastTrack'], version: '1.0.0', published: '2026-01-01', updated: '2026-02-03',
  whatItIs: 'Click [bad](javascript:alert(1)) or [good](https://example.com).',
  whyUseIt: ['Reason with `code` and **bold**'],
  howToUse: '1. First\n2. Second\n\n```powershell\nGet-Date <# x #>\n```',
  prerequisites: ['Needs <img src=x onerror=alert(1)>'],
  url: 'https://github.com/microsoft/FastTrack/tree/master/scripts/demo', source: 'scripts/demo/README.md'
};
const context = resources => ({ resources, repositoryRoot: undefined });

// 1. Untrusted metadata is escaped everywhere it is rendered.
const page = renderResourcePage(base, context([base]));
assert(!page.includes('<script>alert(1)</script>'), 'Title markup must be escaped.');
assert(!page.includes('<img src=x'), 'Prerequisite markup must be escaped.');
assert(!page.includes('<b>bold</b>'), 'Summary markup must be escaped.');
assert(!/href="javascript:/i.test(page), 'javascript: links must never be rendered.');
assert(page.includes('href="https://example.com"'), 'https links must still render.');
assert(page.includes('<code>code</code>') && page.includes('<strong>bold</strong>'), 'Inline Markdown must render.');
assert(page.includes('<pre><code>Get-Date &lt;# x #&gt;'), 'Fenced code must be escaped.');
assert(!page.includes('</script>alert'), 'JSON-LD must not allow script breakout.');

// 2. Archived resources are noindex and excluded from the sitemap and feed.
const archived = { ...base, slug: 'old', title: 'Old', status: 'archived' };
assert(renderResourcePage(archived, context([archived])).includes('name="robots" content="noindex"'), 'Archived pages must be noindex.');
assert(!renderResourcePage(base, context([base])).includes('noindex'), 'Active pages must be indexable.');
const sitemap = renderSitemap([base, archived]);
assert(sitemap.includes('/r/demo/') && !sitemap.includes('/r/old/'), 'Sitemap must list active resources only.');
const feed = renderFeed([base, archived]);
assert(feed.includes('/r/demo/') && !feed.includes('/r/old/'), 'Feed must list active resources only.');

// 3. Ordered lists keep their numbering across fenced blocks.
assert(renderMarkdown('3. Third\n4. Fourth').includes('<ol start="3"'), 'Ordered lists must keep their start number.');

// 3b. Apps get their own label and badge instead of the Agent bundle wording.
const appResource = { ...base, slug: 'demo-app', type: 'app', category: 'Copilot Managed Runtime', artifact: undefined, format: 'bundle' };
const appPage = renderResourcePage(appResource, context([appResource]));
assert(appPage.includes('Apps') && appPage.includes('bundle · App') && !appPage.includes('bundle · Agent'), 'App pages must show the Apps label and the App bundle badge.');
assert(indexSource.includes("{ id: 'app', label: 'Apps'") && indexSource.includes('--type-app:'), 'index.html must define the Apps type and its colour.');

// 4. The landing page hides archived resources and has no hard-coded counts.
assert(indexSource.includes("r.status !== 'archived'"), 'index.html must hide archived resources by default.');
assert(!/countDisplay = "\d+"/.test(indexSource), 'index.html must not hard-code resource counts.');
assert(!/Browse all \d+ scripts/.test(indexSource), 'index.html must not hard-code the script total.');
assert(!/\d+ resource types/.test(indexSource.replace('id="heroTypeCount">Resource types', '')), 'index.html must derive the resource-type count.');

// 5. Only the four main types have filter pills; Prompts and Skills stay hidden for now.
assert(/id: 'prompt'[^\n]*hidden: true/.test(indexSource), 'The Prompts pill must stay hidden.');
assert(/id: 'skill'[^\n]*hidden: true/.test(indexSource), 'The Skills pill must stay hidden.');
for (const id of ['strategy', 'agent', 'analytics', 'app', 'script']) {
  assert(!new RegExp(`id: '${id}'[^\\n]*hidden: true`).test(indexSource), `The ${id} pill must stay visible.`);
}

// 6. The highlight row is driven by a tag, not hand-written content.
assert(/const HIGHLIGHT = \{\s*tag: '[a-z0-9-]+'/.test(indexSource), 'index.html must define the HIGHLIGHT tag.');
assert(!/id="spotlight"/.test(indexSource), 'The hand-written spotlight must not return.');

// 7. Download buttons: only resources with a derived file get one, and it opens a counted page.
const downloadable = { ...base, slug: 'dl', title: 'Download demo', download: 'scripts/demo/My Script.ps1', downloadName: 'My Script.ps1', downloadSize: 2048 };
const downloadPage = renderResourcePage(downloadable, context([downloadable]));
assert(downloadPage.includes('<a class="btn" href="download/" aria-label="Download My Script.ps1 (2 KB)">'), 'The Download button must open the counted download page.');
assert(downloadPage.includes('<span class="btn-size">2 KB</span>'), 'The Download button must show the file size.');
assert(!downloadPage.includes('My%20Script.ps1'), 'The resource page must not link the file directly, or the download would not be counted.');
assert(!page.includes('href="download/"'), 'A resource without a download file must not render the button.');

const counted = renderDownloadPage(downloadable);
assert(counted.includes('data-download-slug="dl"') && !counted.includes('data-slug='), 'The download page must identify itself as a download, not a resource view.');
assert(counted.includes('href="../../../scripts/demo/My%20Script.ps1" download="My Script.ps1" data-autodownload'), 'The download page must save the encoded file under its name.');
assert(counted.includes('name="robots" content="noindex"') && counted.includes('rel="canonical" href="https://microsoft.github.io/FastTrack/r/dl/"'), 'The download page must be noindex and point at the resource page.');
assert(counted.includes('href="../">Back to Download demo</a>') && counted.includes('src="../../../assets/resource-page.js" data-clarity='), 'The download page must link back and load the shared script from three levels down.');
assert(!/https:\/\/microsoft\.github\.io\/FastTrack\/r\/dl\/download/.test(renderSitemap([downloadable]) + renderFeed([downloadable])), 'Download pages must stay out of the sitemap and feed.');

// 8. Every page that loads Clarity carries the footer and the informational privacy notice, and
// nothing sends a consent signal: the notice is information only and has no choice to record.
const assetsDirectory = join(toolDirectory, '..', '..', 'assets');
const costToolSource = readFileSync(join(toolDirectory, '..', '..', 'copilot-agent-strategy', 'copilot-agents-cost-tool', 'index.html'), 'utf8');
const privacyScript = readFileSync(join(assetsDirectory, 'privacy-notice.js'), 'utf8');
const footerStyles = readFileSync(join(assetsDirectory, 'site-footer.css'), 'utf8');
const resourcePageSource = readFileSync(join(assetsDirectory, 'resource-page.js'), 'utf8');
const footerPages = {
  'a resource page': [page, '../../assets/'],
  'a download page': [counted, '../../../assets/'],
  'the catalog': [indexSource, 'assets/'],
  'the cost calculator': [costToolSource, '../../assets/']
};
for (const [name, [source, assets]] of Object.entries(footerPages)) {
  // Exact-match lookups: a substring test on a URL says nothing about which host it names.
  const hrefs = new Set([...source.matchAll(/href="([^"]*)"/g)].map(match => match[1]));
  assert(hrefs.has('https://www.microsoft.com/en-us/legal/terms-of-use'), `${name} must link the Microsoft Terms and Conditions.`);
  assert(hrefs.has('https://privacy.microsoft.com/en-us/privacystatement'), `${name} must link the Microsoft Privacy Statement.`);
  assert(/<button type="button"[^>]*data-privacy-notice[^>]*hidden>Privacy notice<\/button>/.test(source), `${name} must carry a Privacy notice button that the script reveals.`);
  assert(source.includes(`src="${assets}privacy-notice.js" defer`), `${name} must load the shared privacy notice script.`);
}
for (const name of ['a resource page', 'a download page', 'the catalog']) {
  const [source, assets] = footerPages[name];
  assert(source.includes(`href="${assets}site-footer.css"`), `${name} must load the shared footer styles.`);
  assert(source.includes('class="site-footer-brand"') && source.includes('Disclaimer: This community catalog'), `${name} must carry the Microsoft | FastTrack footer with its as-is disclaimer.`);
}
assert(!/consent(v2)?['"]\s*[,)]/i.test(privacyScript + page + counted + indexSource + costToolSource + resourcePageSource), 'No page or script may call the Clarity consent API.');
assert(!/clarity\(/.test(privacyScript), 'The privacy notice must not call Clarity.');
assert(/\.site-footer-brand/.test(footerStyles) && /\.site-footer-legal/.test(footerStyles), 'The shared footer styles must define the brand and legal rows.');
assert(/role', 'dialog'/.test(privacyScript) && /aria-modal/.test(privacyScript) && /Escape/.test(privacyScript), 'The privacy notice must be an accessible modal that closes on Escape.');

const resourcePageScript = readFileSync(join(toolDirectory, '..', '..', 'assets', 'resource-page.js'), 'utf8');
assert(resourcePageScript.includes("'resource_download'") && resourcePageScript.includes('data-autodownload'), 'The shared script must record the download and start it.');

const catalogResources = JSON.parse(readFileSync(ensureCatalog(), 'utf8')).resources;
const bySlug = slug => catalogResources.find(resource => resource.slug === slug);
assert(bySlug('agent-365-enablement-checklist')?.downloadName === 'agent-365-enablement-checklist.html', 'The checklist must download as a named single HTML file.');
assert(bySlug('microsoft-agent-365-technical-advisory')?.downloadName === 'Agent-365-Technical-Advisory.pdf', 'The advisory must download its PDF.');
assert(catalogResources.filter(resource => resource.status === 'archived').every(resource => !resource.download), 'Archived resources must not offer a download.');
assert(catalogResources.filter(resource => ['bundle', 'declarative', 'md'].includes(resource.format)).every(resource => !resource.download), 'Bundles, declarative agents and Markdown resources must not offer a download.');
assert(/btnDetailDownload/.test(indexSource) && indexSource.includes('/download/`'), 'index.html must send the Download button to the counted download page.');
assert(!/id="btnDetailDownload"[^>]*\sdownload[\s>]/.test(indexSource), 'The landing Download button must not link the file directly.');

// 9. View counts: every resource shows its count in the list and the detail sidebar once the stats
// file has loaded (a low or missing count is not hidden), and Popular ranks by those counts.
assert(!/MIN_VIEWS_SHOWN/.test(indexSource), 'index.html must not hide view counts below a minimum.');
assert(/const hasViews = STATS_LOADED;/.test(indexSource) && /STATS_LOADED = true;/.test(indexSource), 'View counts must show for every resource once the stats file has loaded, and for none when it has not.');
assert(/classList\.toggle\('d-none', !stats\.hasViews\)/.test(indexSource), 'The detail sidebar must show the Views row whenever counts are shown.');
const popularOrder = (/state\.sort === 'popular'\) \{([\s\S]*?)\} else if/.exec(indexSource)?.[1] ?? '').replace(/\/\/.*$/gm, '');
assert(popularOrder.includes('views') && popularOrder.indexOf('views') < popularOrder.indexOf('upvotes'), 'Popular must rank by views first, with upvotes only breaking ties.');

// 10. The static resource pages show the same view count as the catalog. The row is hidden until
// the script has read resource-stats.json, the download pages have none, and the hover text matches.
const resourceCss = readFileSync(join(assetsDirectory, 'resource-page.css'), 'utf8');
const formatIndex = page.indexOf('<dt>Format</dt>');
const viewsIndex = page.indexOf('id="viewsRow" hidden');
assert(formatIndex !== -1 && viewsIndex > formatIndex && viewsIndex < page.indexOf('<dt>Version</dt>'), 'A resource page must carry a hidden Views row between Format and Version.');
assert(page.includes('<dt>Views</dt><dd><span id="viewsValue"></span></dd>'), 'The Views row must have a value element for the script to fill.');
assert(!counted.includes('viewsRow'), 'A download page must not carry a Views row.');
assert(resourcePageSource.includes("'../resource-stats.json'") && resourcePageSource.includes('data.resources[slug]'), 'The shared script must read the slug\'s views from resource-stats.json.');
assert(/\.row\[hidden\]\s*\{\s*display:\s*none/.test(resourceCss), 'A hidden detail row must stay hidden despite the flex layout.');
const viewsTip = source => /VIEWS_TIP = "([^"]+)"/.exec(source)?.[1];
assert(viewsTip(indexSource) && viewsTip(indexSource) === viewsTip(resourcePageSource), 'The catalog and the resource pages must explain view counts with the same text.');

// 11. The site reads the latest view counts from the staged stats on raw.githubusercontent.com, because
// publishing them to master needs a pull request that Actions cannot open. Only the counts are taken,
// and the committed file stays the fallback.
const liveStatsSource = readFileSync(join(assetsDirectory, 'live-stats.js'), 'utf8');
const workflowSource = readFileSync(join(toolDirectory, '..', '..', '.github', 'workflows', 'traffic-stats.yml'), 'utf8');
const stagingBranch = /STAGING_BRANCH:\s*(\S+)/.exec(workflowSource)?.[1];
assert(stagingBranch, 'The traffic workflow must name its staging branch.');
const liveContext = { setTimeout, clearTimeout };
liveContext.window = liveContext;
vm.runInNewContext(liveStatsSource, liveContext);
const liveStats = liveContext.FastTrackLiveStats;
assert(liveStats.url === `https://raw.githubusercontent.com/microsoft/FastTrack/${stagingBranch}/resource-stats.json`, 'The live stats URL must point at resource-stats.json on the workflow\'s staging branch.');

const localDoc = { generatedAt: '2026-11-02T19:13:42.161Z', sources: { views: 'clarity+github-traffic' }, resources: { a: { views: 10 } } };
const liveDoc = (overrides = {}) => ({
  generatedAt: '2026-11-03T06:04:00.000Z', sources: { views: 'clarity+github-traffic' },
  resources: { a: { views: 12, upvotes: 99, discussion: { url: 'https://example.com' } }, b: { views: 3.4 }, bad: { views: 'x' }, neg: { views: -1 } },
  ...overrides
});
assert(JSON.stringify(liveStats.pick(localDoc, liveDoc())) === '{"a":12,"b":3}', 'Newer staged stats must supply rounded view counts only, and skip invalid ones.');
assert(liveStats.pick(localDoc, liveDoc({ generatedAt: localDoc.generatedAt }))?.a === 12, 'Staged stats rendered at the same moment as the local file must be accepted.');
assert(liveStats.pick(localDoc, liveDoc({ generatedAt: '2026-11-02T06:04:00.000Z' })) === null, 'Staged stats older than the local file must be ignored.');
assert(liveStats.pick(localDoc, liveDoc({ sources: { views: 'clarity' } })) === null, 'Staged stats counted by a different method must be ignored.');
assert(liveStats.pick(localDoc, liveDoc({ generatedAt: 'soon' })) === null && liveStats.pick({ ...localDoc, generatedAt: undefined }, liveDoc()) === null, 'A missing or invalid timestamp must not be trusted.');
assert(liveStats.pick(localDoc, null) === null && liveStats.pick(localDoc, { resources: 'x' }) === null && liveStats.pick(null, liveDoc()) === null && liveStats.pick(localDoc, liveDoc({ resources: {} })) === null, 'Unusable staged stats must fall back to the local file.');

liveContext.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(liveDoc()) });
assert((await liveStats.fetch())?.resources?.a?.views === 12, 'A readable staged file must be returned.');
liveContext.fetch = () => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
assert(await liveStats.fetch() === null, 'An HTTP error must resolve to null, not throw.');
liveContext.fetch = () => Promise.reject(new Error('offline'));
assert(await liveStats.fetch() === null, 'A network failure must resolve to null, not throw.');

assert(indexSource.includes('<script src="assets/live-stats.js"></script>') && indexSource.indexOf('assets/live-stats.js') < indexSource.indexOf('// --- DATASET ---'), 'The catalog must load live-stats.js before its main script.');
assert(/window\.FastTrackLiveStats\.pick\(statsData, live\)/.test(indexSource) && /STATS\[slug\] = \{ \.\.\.\(STATS\[slug\] \|\| \{\}\), views: liveViews\[slug\] \}/.test(indexSource), 'The catalog must take only the view counts from the staged stats.');
assert(page.includes('src="../../assets/live-stats.js" defer') && page.indexOf('live-stats.js') < page.indexOf('resource-page.js'), 'A resource page must load live-stats.js before resource-page.js.');
assert(!counted.includes('live-stats.js'), 'A download page must not load the live stats.');
assert(/FastTrackLiveStats\.pick\(data, results\[1\]\)/.test(resourcePageSource), 'The resource page script must prefer the staged view counts.');
const hostsNamedInPrivacyNotice = new Set(privacyScript.match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) ?? []);
assert(hostsNamedInPrivacyNotice.has(new URL(liveStats.url).hostname), 'The privacy notice must name the host the live stats are read from.');

console.log('Static resource pages and landing-page guards are valid.');
