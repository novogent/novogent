---
id: prompt-submit-needs-submission-id
type: trap
scope:
  - packages/hermes/**
created: 2026-11-28
verified: 2026-11-28
links:
  - packages/hermes/src/connection.ts
tags:
  - hermes
  - gateway
---

# prompt.submit fails without a submission_id

Hermes `prompt.submit` needs a `submission_id`; without it the call fails with an invalid-params error. `BotConnection.send` makes one `randomUUID()` per send and passes it to the first submit and to the retry after a reopen, so a retry is the same submission.

**Why:** Nothing at the call site marks the field as required, so dropping or reusing it looks harmless, and the resulting error does not name the missing field.

**Apply:** Give every new prompt its own fresh id and reuse it only for a retry of that same prompt; a new caller of prompt.submit (another session, a test client) follows the same rule.
