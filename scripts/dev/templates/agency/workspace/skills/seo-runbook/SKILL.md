---
name: seo-runbook
description: "SEO work for clients: weekly ranking snapshots, finding what fell, technical audits and fixes, local listings. Use for any ranking, crawl, redirect or search console task."
---

# SEO runbook

## Weekly

1. Record this week's positions: one `add seo` line per tracked keyword, `{"client","keyword","position","url"}`.
2. Find what fell: `node company/bin/agency.mjs seo movers --drop 3`.
3. For each keyword that fell, open the page, check its title, internal links and whether it still answers the query, and decide the fix.

## Fixes

- A fix on the client's site that needs code is a card for the developer: `assign_work` to `dev`, naming the page, the change and how you will check it.
- A fix that needs new or rewritten text goes to `content` the same way.
- A redirect map lives in the client's project folder as `redirects.csv` with `from,to,status`.

## Audit

A technical audit is `reports/clients/<client-id>/seo-audit-<day>.md`: crawl errors, redirect chains, missing titles, slow templates, each with its fix and an owner.
