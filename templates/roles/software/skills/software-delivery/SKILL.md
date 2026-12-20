---
name: software-delivery
description: "Taking a software project through its stages with milestones, the board and updates. Use for any project plan, milestone, release or project update."
---

# Software delivery

## Stages

| Stage     | Done when                                                                              |
| --------- | -------------------------------------------------------------------------------------- |
| discovery | Goals, pages or features and open questions are written, and whoever ordered it agrees |
| design    | Flows and screens are agreed                                                           |
| build     | Every card of the milestone is done and its tests pass                                 |
| qa        | The release checklist passes on the version that will go out                           |
| release   | It is live and someone saw it work                                                     |
| care      | Regular updates and fixes                                                              |

A step on: `node company/bin/records.mjs set projects <id> '{"stage":"qa"}'`. A milestone: `node company/bin/records.mjs add milestones '{"id":"<project>-<short-name>","project":"<id>","name":"...","due":"YYYY-MM-DD"}'`, and when it is done `node company/bin/records.mjs set milestones <id> '{"done":"YYYY-MM-DD"}'`.

## Work on the board

- One card per change someone can see, small enough for one day, naming the project.
- A card waiting on a person is blocked with what is needed and from whom.
- `node company/bin/records.mjs report milestones-due` lists milestones three days out or late. Whoever ordered the project hears it that day, with the new date and the reason.
