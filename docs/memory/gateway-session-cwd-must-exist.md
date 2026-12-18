---
id: gateway-session-cwd-must-exist
type: trap
scope:
  - packages/hermes/**
  - apps/server/src/services.ts
  - scripts/dev/setup-hermes.mjs
created: 2026-11-28
verified: 2026-11-28
links:
  - apps/server/src/services.ts
  - scripts/dev/setup-hermes.mjs
  - apps/server/.env.schema
tags:
  - hermes
  - gateway
  - env
---

# The gateway session cwd must be an existing absolute directory

The `cwd` that session.create receives (NOVOGENT_WORKSPACE, passed through services.ts) must be the absolute path of a directory that exists, or the Bot Chat create fails. Development uses `.dev/workspace`, which setup-hermes.mjs creates and prints as an absolute path.

**Why:** NOVOGENT_WORKSPACE is free text in apps/server/.env and nothing checks it before the gateway sees it, so a relative or missing path only shows up as a failed Bot Chat open.

**Apply:** Set NOVOGENT_WORKSPACE to the absolute path setup-hermes.mjs prints (or `$PWD/.dev/workspace`), and create the directory before pointing a server, contract run or test stack at it.
