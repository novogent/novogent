---
id: gateway-session-create-refuses-hidden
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

# Hermes session.create refuses a hidden parameter

The gateway rejects session.create when it carries a `hidden` parameter, so a Bot Chat cannot be created hidden. createBotChat in connection.ts sends only `title`, `follow_profile_config: true` and `cwd`; the rest of the open flow, including the refused eager `session.title`, is in the hermes architecture reference.

**Why:** A refused create leaves the Bot without a Bot Chat, and history and send both open it first, so every call for that Bot fails until the parameter is removed.

**Apply:** Do not add `hidden` to session.create; hidden chats are found with `session.list {include_hidden: true}` as findBotChat does. The owner for this fact is the session.create row of .agents/skills/novogent/references/hermes/gateway-methods.md.
