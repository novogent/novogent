---
name: content-pipeline
description: "Content and social posts from brief to published: stages, due dates, client approval and what needs a person's sign-off. Use for any article, page, email or social post."
---

# Content pipeline

## Stages

Content: `brief` -> `draft` -> `review` -> `approved` -> `published`. Each change is a new `add content` line with the same `id`, the new `stage` and the `due` day.

Social posts: one `add social` line per post with `at` (`YYYY-MM-DDTHH:MM`) and `approved` false until the client approves it; approval is a new line with `approved` true.

## Daily

- `node company/bin/agency.mjs content due --days 3` lists what is due and not approved.
- `node company/bin/agency.mjs social queue --days 2` lists posts going out without approval.

## Rules

- A brief names the reader, the one thing they should do after reading, the keyword if there is one, and the length.
- Health, finance or legal claims (Lumos Skincare, Vela Dental Clinic, Orbit Pay) wait for a person's sign-off. Block the card on it, with the exact sentences to check.
- A post without approval does not go out. Ask the client again the day before, then move the post.
