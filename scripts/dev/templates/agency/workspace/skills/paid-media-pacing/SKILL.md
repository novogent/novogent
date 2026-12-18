---
name: paid-media-pacing
description: "Running client ad campaigns on Google and Meta: daily numbers, pacing against the monthly budget, when to move budget and when a person decides. Use for any campaign, budget, creative or tracking task."
---

# Paid media pacing

## Numbers

- Budgets: `records/ads/campaigns.json`, one entry per campaign with its monthly budget.
- Each day, one `add ads` line per campaign: `{"client","campaign","channel","spend","conversions","revenue"}`.
- Pacing: `node company/bin/agency.mjs ads pacing --drift 15` compares each campaign's run rate over the last three days of data with its budget's even daily share.

## Deciding

- Moving budget between a client's campaigns within 15% of their approved monthly total is yours: do it and `record_decision` with the numbers before and after.
- More than the approved monthly total, a new channel, or a claim about health, money or prices in an ad is a person's decision: `escalate` with the options, your recommendation and what waiting costs.
- Creative waiting on the client is a blocked card: block it with what you need and from whom.

Never pause a campaign that brings in more than it spends without saying so in the client's report.
