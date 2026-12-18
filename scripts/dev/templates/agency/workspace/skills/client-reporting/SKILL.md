---
name: client-reporting
description: "Writing a client's weekly report from the records: paid media, SEO, content and delivery numbers, what changed and what comes next. Use for any client report or when a client asks how things are going."
---

# Client reporting

A report is `reports/clients/<client-id>/<day>.md`.

## Numbers, from the command

- Paid media: `node company/bin/agency.mjs ads pacing --drift 0` lists every campaign's run rate against its budget. Spend, conversions and revenue per day are in `records/ads/`.
- SEO: `node company/bin/agency.mjs seo movers --drop 1` lists every keyword that fell; compare with `records/seo/` for the full table.
- Content: `node company/bin/agency.mjs content due --days 14`.
- Delivery: `node company/bin/agency.mjs delivery status`.

## Shape

1. One sentence: the week in a number the client cares about (sign-ups, revenue, ranking, milestone).
2. What we did, three to five lines, each with its result.
3. What we change next week, with who does it.
4. What we need from the client, if anything, with a date.

Never round a bad number into a good one; name the cause and the fix. Publish the internal summary of all clients with `publish_report` so the company's people read it under Reports.
