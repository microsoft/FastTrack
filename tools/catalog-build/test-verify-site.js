import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { SITE_URL } from './site-pages.js';
import { verifySite } from './verify-site.js';

// Builds a tiny valid site in a temp folder, then breaks it one way at a time and
// checks that verifySite reports each problem.

const resources = [
  { slug: 'tool', title: 'Tool', status: 'active', source: 'scripts/Tool/README.md', download: 'scripts/Tool/Tool.ps1' },
  { slug: 'guide', title: 'Guide', status: 'active', source: 'guides/Guide/README.md' },
  { slug: 'old', title: 'Old', status: 'archived', source: 'archive/Old/README.md' }
];

function write(root, path, content) {
  const file = join(root, ...path.split('/'));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function validSite() {
  const root = mkdtempSync(join(tmpdir(), 'verify-site-'));
  write(root, 'index.html', '<!DOCTYPE html><title>FastTrack</title>');
  write(root, 'catalog.json', JSON.stringify({ count: resources.length, resources }));
  for (const resource of resources) {
    write(root, `r/${resource.slug}/index.html`, '<!DOCTYPE html>');
    write(root, resource.source, '# readme');
    if (resource.download) {
      write(root, `r/${resource.slug}/download/index.html`, '<!DOCTYPE html>');
      write(root, resource.download, 'Write-Host hi');
    }
  }
  const urls = [SITE_URL, `${SITE_URL}r/tool/`, `${SITE_URL}r/guide/`].map(loc => `<url><loc>${loc}</loc></url>`).join('');
  write(root, 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`);
  write(root, 'feed.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title>A &amp; B</title><link href="x" rel="self"/><entry><id>1</id></entry></feed>\n');
  return root;
}

const cases = [
  ['a complete site passes', root => root, []],
  ['catalog.json missing', root => rmSync(join(root, 'catalog.json')), ['catalog.json is missing or empty']],
  ['catalog.json invalid', root => write(root, 'catalog.json', '{ nope'), ['catalog.json is not valid JSON']],
  ['catalog.json without resources', root => write(root, 'catalog.json', '{"count":0,"resources":[]}'), ['contains no resources']],
  ['catalog count mismatch', root => write(root, 'catalog.json', JSON.stringify({ count: 5, resources })), ['does not match']],
  ['resource page missing', root => rmSync(join(root, 'r', 'guide', 'index.html')), ['r/guide/index.html is missing']],
  ['download page missing', root => rmSync(join(root, 'r', 'tool', 'download'), { recursive: true }), ['r/tool/download/index.html is missing']],
  ['download file missing', root => rmSync(join(root, 'scripts', 'Tool', 'Tool.ps1')), ['scripts/Tool/Tool.ps1 (download of tool) is missing']],
  ['source README missing', root => rmSync(join(root, 'guides', 'Guide', 'README.md')), ['guides/Guide/README.md (source of guide) is not in the site']],
  ['sitemap malformed', root => write(root, 'sitemap.xml', '<urlset><url></urlset>'), ['sitemap.xml is not well-formed']],
  ['sitemap missing a resource', root => write(root, 'sitemap.xml', `<urlset><url><loc>${SITE_URL}r/tool/</loc></url></urlset>`), ['sitemap.xml does not list r/guide/']],
  ['feed missing', root => rmSync(join(root, 'feed.xml')), ['feed.xml is missing or empty']],
  ['feed with an unescaped ampersand', root => write(root, 'feed.xml', '<feed><title>A & B</title><entry/></feed>'), ['feed.xml contains an unescaped']],
  ['feed with the wrong root', root => write(root, 'feed.xml', '<rss><entry></entry></rss>'), ['feed.xml should have a <feed> root']],
  ['feed without entries', root => write(root, 'feed.xml', '<feed><title>x</title></feed>'), ['feed.xml has no entries']],
  ['index.html missing', root => rmSync(join(root, 'index.html')), ['index.html is missing or empty']]
];

for (const [name, mutate, expected] of cases) {
  const root = validSite();
  try {
    mutate(root);
    const problems = verifySite(root);
    if (expected.length === 0) {
      assert.deepEqual(problems, [], `${name}: ${problems.join('; ')}`);
    } else {
      for (const fragment of expected) {
        assert.ok(problems.some(problem => problem.includes(fragment)), `${name}: expected a problem containing "${fragment}", got ${JSON.stringify(problems)}`);
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const folder of ['.git', '.github', 'node_modules', 'tools/catalog-build/node_modules']) {
  const root = validSite();
  try {
    write(root, `${folder}/file`, 'x');
    assert.deepEqual(verifySite(root), [], `${folder} is allowed when not checking a staged site`);
    assert.ok(verifySite(root, { staged: true }).some(problem => problem.includes(`${folder} must not be published`)), `${folder} must be rejected in a staged site`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

console.log(`Site verification checks passed (${cases.length + 4} scenarios).`);
