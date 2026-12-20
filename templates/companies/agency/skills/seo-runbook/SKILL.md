---
name: seo-runbook
description: "Search work for clients: weekly positions, finding what fell, audits and fixes, local listings. Use for any ranking, crawl, redirect or search console task."
---

# Search runbook

## Weekly

1. Record this week's positions, one line per term: `node company/bin/records.mjs add rankings '{"client":"<client-id>","keyword":"...","position":7,"url":"/page"}'`.
2. `node company/bin/records.mjs report rank-drops` lists the terms that fell three places or more since the last snapshot.
3. For each, open the page: does it still answer the search, did its title, links or address change, who is above it now? Decide the fix.

## Fixes

- A fix in code or text is a card for whoever keeps it, with the page, the change and how you will check it.
- A redirect map is `redirects.csv` in the client's project folder, with `from,to,status`.

## Audit

An audit is `reports/clients/<client-id>/search-audit-<day>.md`: crawl errors, redirect chains, missing titles, slow pages, each with its fix and who does it.
