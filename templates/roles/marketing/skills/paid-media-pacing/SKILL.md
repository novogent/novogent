---
name: paid-media-pacing
description: "Running ad campaigns: daily numbers, spend against the monthly budget, when to move budget and what goes to a person. Use for any campaign, budget, creative or tracking task."
---

# Paid media pacing

## Numbers

- A campaign: `node company/bin/records.mjs add campaigns '{"id":"<short-name>","channel":"search","budget":900,"open":true}'`, with its monthly budget.
- Each day, one line per campaign: `node company/bin/records.mjs add ads '{"campaign":"<id>","spend":31.5,"conversions":4,"revenue":210}'`.
- `node company/bin/records.mjs report ads-pace` compares the last three days of spend with the budget's even daily share and lists campaigns 15% or more away. `--drift 0` lists all.

## Deciding

- Moving budget between campaigns inside the approved monthly total is yours: do it and `record_decision` with the numbers before and after.
- More than the approved total, a new channel, or a claim about health, money or prices: decide it and `record_decision` when the operating policy leaves it to you (its spending limit and closed list); otherwise `escalate` with the options, your recommendation and what waiting costs.
- Judge a campaign on at least a week and thirty conversions. Before that, change nothing but a broken setting.

Never stop a campaign that brings in more than it spends without saying so in the next report.
