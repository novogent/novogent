---
name: software-delivery
description: "Delivering a client software project through its stages, discovery, design, build, QA, release and care, with milestones, the Kanban board and client updates. Use for any project plan, sprint, milestone, release or client update."
---

# Software delivery

## Stages

| Stage     | Done when                                                                             | Owner    |
| --------- | ------------------------------------------------------------------------------------- | -------- |
| discovery | Goals, pages or features and open questions are written and the client signs them off | delivery |
| design    | Flows and screens are signed off by the client                                        | design   |
| build     | Every card of the milestone is done and its tests pass                                | dev      |
| qa        | The QA Bot's checklist passes on the release candidate                                | qa       |
| release   | It is live and the client confirmed it                                                | delivery |
| care      | Monthly updates and fixes under the care plan                                         | dev      |

The stage, milestones and risks of a project are in `records/delivery/projects/<project>.json`. Change the stage by editing that file; mark a milestone with `node company/bin/agency.mjs delivery done --project <id> --milestone "<name>"`.

## Work on the board

- One card per change a client can see, small enough for one day. Hand it with `assign_work` to `design`, `dev` or `qa`, naming the project.
- A card waiting on the client is blocked with what is needed and from whom.
- Each morning: `node company/bin/agency.mjs delivery status --check`. A milestone three days out or late goes into the client's update that day, with the new date and why.

## Client updates

Weekly, in the client's report (see client-reporting): what shipped, what is next, what we need from them.
