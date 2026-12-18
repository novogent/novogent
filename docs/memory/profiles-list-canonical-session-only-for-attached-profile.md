---
id: profiles-list-canonical-session-only-for-attached-profile
type: trap
scope:
  - packages/hermes/**
created: 2026-11-28
verified: 2026-11-28
links:
  - packages/hermes/src/connection.ts
  - packages/hermes/src/hub.ts
  - packages/hermes/src/schemas.ts
tags:
  - hermes
  - gateway
  - bot-chat
---

# profiles.list returns canonical_session only for the attached profile

`profiles.list {include_sessions: true}` fills `canonical_session` only for the profile whose gateway the client authenticated to; other profiles come back without it. Bot Chat lookup therefore runs `session.list {title, include_hidden: true}` on each Bot's own connection (findBotChat).

**Why:** listBots runs profiles.list on the default profile's gateway, so reading every Bot's chat from that one response finds none for ada or bora.

**Apply:** Never resolve a Bot Chat from profiles.list; open it with hub.bot(profile).openBotChat(). canonical_session stays nullish in hermesProfileSchema and nothing reads it.
