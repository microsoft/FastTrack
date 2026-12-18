import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_URL } from './site-pages.js';

// Checks that a built site is complete before it is published. Run it against the staged
// deployment folder (_site) so it verifies exactly what GitHub Pages will serve:
//   node verify-site.js _site --staged
// Without arguments it checks the repository root, which is what npm run check uses after
// building. --staged also rejects folders that must never be published.

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const entities = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/;
const forbiddenFolders = ['.git', '.github', 'node_modules', 'tools/catalog-build/node_modules'];

function isNonEmptyFile(path) {
  return existsSync(path) && statSync(path).isFile() && statSync(path).size > 0;
}

// Small well-formedness check (balanced tags, valid entities, expected root) so the
// verifier needs no dependencies.
function xmlProblems(label, text, rootName) {
  const body = text
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const stack = [];
  let root;
  let cursor = 0;
  for (const match of body.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)>/g)) {
    if (entities.test(body.slice(cursor, match.index))) return [`${label} contains an unescaped "&"`];
    cursor = match.index + match[0].length;
    const [, closing, name, , selfClosing] = match;
    if (closing) {
      if (stack.pop() !== name) return [`${label} is not well-formed XML (unexpected </${name}>)`];
    } else if (!selfClosing) {
      if (stack.length === 0) {
        if (root) return [`${label} has more than one root element`];
        root = name;
      }
      stack.push(name);
    } else if (stack.length === 0) {
      root ??= name;
    }
  }
  if (stack.length > 0) return [`${label} is not well-formed XML (<${stack.at(-1)}> is never closed)`];
  if (/<(?![/!?A-Za-z_])/.test(body)) return [`${label} is not well-formed XML (stray "<")`];
  if (root !== rootName) return [`${label} should have a <${rootName}> root element`];
  return [];
}

export function verifySite(siteRoot, { staged = false } = {}) {
  const root = resolve(siteRoot);
  const problems = [];
  const at = (...parts) => join(root, ...parts);

  const catalogFile = at('catalog.json');
  let catalog;
  if (!isNonEmptyFile(catalogFile)) {
    problems.push('catalog.json is missing or empty');
  } else {
    try {
      catalog = JSON.parse(readFileSync(catalogFile, 'utf8'));
    } catch (error) {
      problems.push(`catalog.json is not valid JSON: ${error.message}`);
    }
  }

  if (catalog) {
    const resources = Array.isArray(catalog.resources) ? catalog.resources : [];
    if (resources.length === 0) problems.push('catalog.json contains no resources');
    if (catalog.count !== resources.length) {
      problems.push(`catalog.json count (${catalog.count}) does not match its resources (${resources.length})`);
    }

    for (const resource of resources) {
      const name = resource.slug ?? resource.title ?? '(unnamed resource)';
      if (!resource.slug) {
        problems.push(`catalog resource "${name}" has no slug`);
        continue;
      }
      if (!isNonEmptyFile(at('r', resource.slug, 'index.html'))) {
        problems.push(`r/${resource.slug}/index.html is missing or empty`);
      }
      if (resource.source && !existsSync(at(...resource.source.split('/')))) {
        problems.push(`${resource.source} (source of ${resource.slug}) is not in the site`);
      }
      if (resource.download) {
        if (!isNonEmptyFile(at('r', resource.slug, 'download', 'index.html'))) {
          problems.push(`r/${resource.slug}/download/index.html is missing or empty`);
        }
        if (!isNonEmptyFile(at(...resource.download.split('/')))) {
          problems.push(`${resource.download} (download of ${resource.slug}) is missing or empty`);
        }
      }
    }

    const active = resources.filter(resource => resource.status !== 'archived' && resource.slug);

    if (!isNonEmptyFile(at('sitemap.xml'))) {
      problems.push('sitemap.xml is missing or empty');
    } else {
      const sitemap = readFileSync(at('sitemap.xml'), 'utf8');
      const sitemapProblems = xmlProblems('sitemap.xml', sitemap, 'urlset');
      problems.push(...sitemapProblems);
      if (sitemapProblems.length === 0) {
        const listed = new Set([...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1]));
        for (const resource of active) {
          if (!listed.has(`${SITE_URL}r/${resource.slug}/`)) problems.push(`sitemap.xml does not list r/${resource.slug}/`);
        }
      }
    }

    if (!isNonEmptyFile(at('feed.xml'))) {
      problems.push('feed.xml is missing or empty');
    } else {
      const feed = readFileSync(at('feed.xml'), 'utf8');
      const feedProblems = xmlProblems('feed.xml', feed, 'feed');
      problems.push(...feedProblems);
      if (feedProblems.length === 0 && active.length > 0 && !feed.includes('<entry>')) {
        problems.push('feed.xml has no entries');
      }
    }
  }

  if (!isNonEmptyFile(at('index.html'))) problems.push('index.html is missing or empty');

  if (staged) {
    for (const folder of forbiddenFolders) {
      if (existsSync(at(...folder.split('/')))) problems.push(`${folder} must not be published`);
    }
  }

  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const staged = args.includes('--staged');
  const target = args.find(argument => !argument.startsWith('--')) ?? join(toolDirectory, '..', '..');
  const problems = verifySite(target, { staged });
  if (problems.length > 0) {
    console.error(`Site verification failed for ${resolve(target)} with ${problems.length} problem${problems.length === 1 ? '' : 's'}:`);
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`Site verification passed for ${resolve(target)}.`);
  }
}
