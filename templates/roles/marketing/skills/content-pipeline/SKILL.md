---
name: content-pipeline
description: "Content and social posts from brief to published: stages, due days and who approves. Use for any article, page, email or social post."
---

# Content pipeline

## Stages

`brief` -> `draft` -> `review` -> `approved` -> `published`. A new piece: `node company/bin/records.mjs add content '{"id":"<short-name>","title":"...","channel":"blog","stage":"brief","due":"YYYY-MM-DD"}'`. A step on: `node company/bin/records.mjs set content <id> '{"stage":"draft"}'`.

A social post: `node company/bin/records.mjs add posts '{"id":"<short-name>","network":"instagram","at":"YYYY-MM-DDTHH:MM","approved":false}'`. Its approval: `node company/bin/records.mjs set posts <id> '{"approved":true}'`.

## Daily

`node company/bin/records.mjs report content-due posts-waiting` lists what is due and not approved.

## Rules

- A brief names the reader, the one thing they should do after reading, the search term if there is one, and the length.
- Check a health, finance or legal claim against its source. When the operating policy leaves such claims to a person, block the card on it with the exact sentences to check.
- Whoever the company named approves: a person, the client or another Bot. When nobody is named, check the piece against its brief and the operating policy, approve it yourself and say so in the report.
- A post without approval does not go out. Ask again the day before, then move the post.
