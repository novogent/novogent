# Setting up an agency

## How an agency works

A lead becomes an offer, the offer a client, the client a stream of work with dates, the work an invoice. Three things go wrong again and again: leads nobody follows, dates that slip in silence, and work nobody bills. The template puts one keeper and one routine on each.

## Choosing the starting team

Start with two or three Bots. The services decide which lead starts:

| They sell                           | Start with                  | Leave out                                                                                |
| ----------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| Marketing                           | `ops`, `sales`, `growth`    | `delivery`, `design`, `dev`, `qa`, `milestones-due`, `nightly-tests`, the goal `on-time` |
| Software or websites                | `ops`, `sales`, `delivery`  | `growth` and its team, their routines, `seo-runbook`, the goal `ad-return`               |
| Both                                | `ops`, `growth`, `delivery` | `sales` until leads pile up; you follow the few there are                                |
| One person, fewer than four clients | `ops`                       | Both leads; you run the clients yourself with their skills turned on for you             |

A Bot under a lead starts only when its `when` line is already true today. Move it to `now` and say which fact made it true.

## What to change, part by part

- **`company`**: one line with the agency's name, what it sells and to whom. Every Bot reads it in its instructions, so write it well.
- **Goals**: the owner's numbers, not the template's. The targets here are examples.
- **Closed list**: the owner's words. Remove `release` without software, `claims` only when no client works in health, finance or law.
- **`holdSends`** is on, because an agency writes to clients in its own name. Turn it off when the owner says messages may go out alone.
- **Records**: remove the datasets of services they do not sell. With fees only, remove `time`, `rates`, `unbilled` and `billing`, and the `unbilled` routine with them.
- **Stages** of leads, content and projects: rename them to the owner's words. The Bots and reports use the names in `records.json`, so change both in the same edit.

## Mistakes seen before

- Setting up eleven Bots on the first day. Most have no work, and the owner reads eleven introductions.
- Keeping a goal the owner did not name because the template has it.
- Leaving `growth` without the skill of work it still does itself.
- Writing the plan's reasons as praise. A reason names a fact the owner told you.
