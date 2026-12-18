# Catalog build

This package generates the static FastTrack catalog from YAML front matter in resource Markdown files.

## Commands

From this directory:

```powershell
npm ci
npm run check
npm run build
```

- `npm run check` validates metadata, builds the catalog and every resource page, verifies that the built site is complete (`verify-site.js`), checks that FastTrack links in resource pages and READMEs resolve to real paths (`npm run check:links`), and runs the unit tests. It exits non-zero and lists every file and invalid field when validation fails. Run it before you open a pull request.
- `npm run build` validates, then writes `catalog.json`, `sitemap.xml`, `feed.xml`, and a shareable page for each resource under `r/` at the repository root. These are generated and ignored by Git; do not edit or commit them.
- `npm run og` renders branded social cards (`assets/og/<slug>.png`) for new resources with a local Edge or Chrome. Use `npm run og -- --all` to re-render every card. Cards are committed, so CI does not need a browser. They are optional for contributors; a maintainer can add one after the resource merges.
- `npm run collect:traffic` collects a GitHub traffic snapshot into `traffic-data/`. See [`traffic-data/README.md`](../../traffic-data/README.md).

The scanner covers `scripts`, `samples`, `tools/SimpleGraph`, `tools/tenant-pool-draw-control`, the supported Copilot agent roots (including `ESS`), `copilot-agent-strategy`, `copilot-analytics-samples`, and top-level prompt Markdown files. It excludes `archive`, `_SAMPLE_Templates`, and `node_modules` paths. Legacy Markdown without front matter is ignored.

See [`docs/CATALOG-METADATA.md`](../../docs/CATALOG-METADATA.md) for the schema and contribution guidance.

## Publishing changes

Generated files are not committed. A pull request changes only the resource files (and `index.html` or tooling when relevant).

1. From this directory, run `npm run check` and fix anything it reports.
2. Open the pull request. The **Build catalog** workflow runs the same check.
3. After the pull request merges to `master`, the **Deploy Pages** workflow (`.github/workflows/deploy-pages.yml`) runs `npm run build`, copies the repository and the generated files into a site folder, verifies that folder, and deploys it to GitHub Pages. Nothing is pushed back to `master`, so branch protection and the organization's pull-request policy do not get in the way.

To preview the site locally, run `npm run build` and serve the repository root. Scripts that read `catalog.json` (`build:stats`, `og`, `create:vote-discussions`, `check:links`, `check:site`) rebuild it first, so they never use a stale copy from an earlier branch.

### What is verified before deploy

`verify-site.js` runs against the staged `_site` folder (`node tools/catalog-build/verify-site.js _site --staged`) after it is assembled and before it is uploaded, so a broken build never replaces the live site. It checks that:

- `catalog.json` is valid JSON, lists at least one resource, and its `count` matches.
- Every resource has a non-empty `r/<slug>/index.html` and its source README in the site.
- Every downloadable resource has `r/<slug>/download/index.html` and its download file.
- `sitemap.xml` and `feed.xml` are well-formed, the sitemap lists every non-archived resource, and the feed has entries.
- `.git`, `.github`, and `node_modules` folders are not published.

`npm run check` runs the same verification against the repository root, and `test-verify-site.js` proves each of these checks fails when it should.

### What is published

The deploy copies the whole repository tree (minus `.git/`, `.github/`, `.vscode/`, and `node_modules/`) so every existing download and resource URL keeps working. Anything committed to `master` can therefore appear on the public site; keep private or customer-specific files out of the repository.

### Maintainers: setup, rollout, and rollback

- **Setup.** The repository's **Settings → Pages → Source** must be **GitHub Actions** before this workflow first runs. Deploy Pages only runs from `master` (pushes and manual runs from other branches are skipped). Start it from the Actions tab (**Run workflow**, branch `master`) to republish without a new commit.
- **After the first merge.** Confirm that the first **Deploy Pages** run is green and that the site's resource pages and `catalog.json` load. Then confirm the next **Collect Traffic Data** run succeeds, since it now builds the catalog itself.
- **A failed deploy** leaves the previous site live. Fix forward on `master`, or revert the offending commit, then re-run Deploy Pages from `master`.
- **Rolling back the whole change.** Revert the pull request that introduced Deploy Pages, set **Settings → Pages → Source** back to **Deploy from a branch** (`master`, `/ (root)`), then run `npm run build` and commit `catalog.json`, `sitemap.xml`, `feed.xml`, and `r/` once through a pull request.

Daily traffic collection and the weekly traffic pull request are separate. See [`traffic-data/README.md`](../../traffic-data/README.md).

## Agent 365 guide and checklist

The [Enablement Checklist](../../copilot-agent-strategy/agent-365-enablement-checklist/) names the step of the [Customer Implementation Guide](../../copilot-agent-strategy/agent-365-customer-implementation-guide/) behind most of its tasks (for example `04 Microsoft Purview, 4.04a`), and each task links to that step. The two files change independently, so these checks keep them aligned. None of them edits content.

**How the links work.** The guide opens `index.html#advanced/<key>` in its Detailed view, scrolls to the step, and highlights it. The key is a step code in lowercase (`4.04a`, `12b`, `pp3`, and `5-0` for step 5·0) or a section number (`04`, or `pp`). The checklist's `guideHref()` builds the address from the first step code in a task's guide reference, or from its section when the reference has no code. The guide builds its list of keys from its own headings, so a new step is linkable as soon as it has a code heading.

**On every pull request** (`npm run check:agent365`, part of `npm run check`):

- Every guide reference in the checklist must name a section or step that exists in the guide, and every reference must include a step code or be section-only. A reference with only a description cannot be linked or verified, and matching one loosely picked the wrong step once.
- The checklist's `guideHref()` must build the address this check expects for every reference, and the guide must offer that address.
- The guide must carry the deep-link script exactly as `guide-deeplinks.js` writes it, and the load-time patch exactly as `guide-performance.js` writes it (it loads only the view being shown, starts a Detailed link while the file is still downloading, and lets the browser skip off-screen task cards). If the guide is regenerated without them, run `npm run patch:guide` and commit the result. The patches are repeatable, and they fail loudly if the guide's structure changed enough that they no longer apply.
- Every guide step and section that the checklist cites must be unchanged since the checklist was last aligned with it. `agent365-sync-state.json` records a fingerprint of each one (its text and links). When you edit a cited step, the check fails and names the checklist tasks that depend on it. Review those tasks against the guide, update whichever is out of date, then run `npm run sync:agent365` and commit the updated state file. The pull request template has a matching checkbox.

It also lists guide steps that no checklist task points at, for information.

**Every Monday** (`.github/workflows/agent365-freshness.yml`):

- Reads both files, checks every Microsoft Learn link they cite, and opens or updates one issue labeled `agent-365-freshness` when something needs a look. It reports broken links, links that moved (with the new address), Learn pages that changed after each file was last reviewed, a review older than 30 days, and a guide that is newer than the checklist review. The issue closes itself when everything is clear.
- A second job opens every address the checklist links to in a real headless browser and checks that the guide finds each step and starts only the view it opened (`npm run test:guide-deeplinks`). Run it locally the same way; it skips if no Edge or Chrome is installed unless you pass `-- --require-browser`.

Run the report on demand with `npm run freshness:agent365` (add `-- --offline` to skip the Learn requests), or start the workflow from the Actions tab.

**Review dates.** Each file records its last review in one place, and the next report measures from that date:

| File | Review date | Update it with |
| --- | --- | --- |
| Checklist | `CONTENT_REVIEWED` in `index.html` | Edit the value |
| Guide | `reviewed.guide` in `agent365-sync-state.json` | `npm run sync:agent365 -- --guide-reviewed` |

Set these only after you have actually reviewed the content against Microsoft Learn. The guide's README `updated` date is separate on purpose, because it also moves for changes that are not a content review.

**If the guide or checklist is regenerated elsewhere**, carry two things over: the guide patches (`npm run patch:guide` applies the deep-link script and the load-time patch to the regenerated guide) and, in the checklist, the `guideHref()` function and the explicit step codes in its guide references. `npm run check` fails until both are back.
