## Category

- [ ] New resource (script, agent, guide, analytics, skill)
- [ ] Update to an existing resource
- [ ] Bug fix
- [ ] Docs, site, or tooling

## What's in this pull request?

<!-- Describe the change and why. If it adds or updates a resource, say what it does and who it helps. -->

## Related issues

<!-- fixes #X, mentioned in #Y -->

## Checklist

- [ ] No private, customer-specific, or unlicensed content, and no secrets
- [ ] README front matter is valid: `npm ci --prefix tools/catalog-build && npm run check --prefix tools/catalog-build` (do not commit `catalog.json`, `sitemap.xml`, `feed.xml`, or `r/`; the site is built when this merges)
- [ ] `version` and `updated` were bumped (and `published` was preserved)
- [ ] Installation and usage steps were tested
- [ ] Files over 5 MB were avoided (link large media instead)
- [ ] If this changes the Agent 365 Customer Implementation Guide or Enablement Checklist: I reviewed the checklist tasks and guide steps that cite each other, then ran `npm run sync:agent365 --prefix tools/catalog-build` (see [the catalog build README](https://github.com/microsoft/FastTrack/blob/master/tools/catalog-build/README.md#agent-365-guide-and-checklist))

See [CONTRIBUTING.md](https://github.com/microsoft/FastTrack/blob/master/CONTRIBUTING.md) for details.
