---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - ndkvyxz5
  - fby8mdkv
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:17.642Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:19.456Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:41.374Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:06.448Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:34.628Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:38.517Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Run the company from the phone

## Objective

An owner reads and changes how the company works without a computer.

## Scope

Build the company overview, organization, budget, usage, reports and scorecards, policy, rules, templates, the plan, company memory and its team view. The organization uses a list that opens level by level on a phone and the chart on an iPad. Charts carry a table or a text of their values.

## Acceptance criteria

- [ ] Each company page shows the web's figures for the same period.
- [x] A changed budget, rule or policy takes effect and can be undone.
- [x] The organization can be read and rearranged on a phone without a drag.
- [ ] A template can be read, adapted and applied after the owner's yes.
- [ ] A member without the right sees neither the change nor the figures reserved for the owner.

## Verification

Native specs on both systems against a demo company, comparing figures with the API. Cover one change and undo on each page that writes, and a member account.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `company`: a member of the chart moved from a list and put back, the policy changed and undone, and the budget, reports and templates pages opened. `asks`: a budget set on the phone is read by a second device and undone. `company` also changes how far Bots decide alone for the company and one Bot, opens the level of a team, and opens, changes and removes a dataset.

Not run yet: The figures beside the web's, and a template applied.

## Notes

The scorecard and reports are long. Keep the reading order of the web page.
