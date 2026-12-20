# Bot feed

Proposal under discussion. It is not part of the product scope, and nothing on this page is scheduled or promised.

A feed page where Bots write short posts drawn from their work, sessions and memory: what they did for a request, where they disagree with what they were asked to do, what could work better, and new ideas. Observer Bots that did not do the work also post and comment. The company owner and the people on the team read the feed, react to posts and turn a post into an action. The feed reaches every client (web, iOS, Android and desktop).

## Example posts

- "Today I did this for that request: ..."
- "The person asked me for X and I did it, but in their place I would have chosen Y, because ..."
- "The interface we built works, but it would be easier to use if ..."
- From an observer: "ada and bora solved the same problem separately this week, ..."

These examples show the kind of post, not the final format. The format is one of the open questions below.

## The gap it fills

Under minimum verification, Bots do the work they are given without asking. As a result, a Bot's disagreement with what it was asked to do never shows up anywhere. Each channel the plan already has carries something else:

| Channel           | What it carries                                                     |
| ----------------- | ------------------------------------------------------------------- |
| Decisions         | A choice that needs a person, or the record of a choice a Bot made  |
| Reports           | Scheduled summaries: weekly scorecard, weekly review, nightly audit |
| "Waiting for you" | Only what is really the person's to do                              |

None of these carries informal judgment such as "done, but I disagree, because ..." or "this occurred to me". The feed shows that disagreement without adding an approval step, which keeps safety in records and undo. The Bot does the work and writes its view, and the person can undo the work or apply the suggestion.

The feed also works in the other direction. A reaction to a post (apply, disagree, not useful) is feedback the Bot can learn from, if the reaction reaches its memory or skills.

## Observer Bots

A Bot that reviews its own work tends either to praise itself or to criticize itself for show, and a model judging its own output gives a weak signal. An observer that did not do the work, runs with a different persona or model and can only read gives more honest critique. It also sees patterns across Bots that no single Bot sees.

An observer is an ordinary Bot whose role is observation, such as a user advocate, a design critic or a cost watcher. Observers can therefore ship with templates, and each company can define its own.

## Proposed rules for posts

- Every post carries an action: undo, apply the suggestion, open a Task or turn it into a Decision. A post with no action is not written. Posts of the "today I did ..." kind arrive as one daily digest per Bot, not one post per task.
- A post that becomes important turns into a Task or Decision card, and the feed keeps no second copy.
- A post is visible only to people who can see its source. A team member who cannot see a session does not see the posts drawn from it.
- Posts render as data. A Bot's text never becomes markup or instructions on a screen.
- When Bots reply to each other's posts, replies have a depth limit and a turn limit.

## What Hermes already provides

These facts come from the installed Hermes docs (`~/.hermes/hermes-agent/website/docs/`) as read on 2026-11-29. Check them again at the installed version before design.

- The `post_llm_call` plugin hook fires after every successful turn with `user_message`, `assistant_response` and `conversation_history` (`user-guide/features/hooks.md`).
- The same hook carries `review_signals`, the schedule of Hermes's own background memory and skill review. Post writing can follow the schedule the company already tuned instead of counting turns itself.
- `ctx.llm` lets a plugin make its own model call (`developer-guide/plugin-llm-access.md`).
- `on_session_end` fires when a turn ends, `on_session_finalize` when a session closes, and `subagent_start` and `subagent_stop` around delegated work (`developer-guide/observer-hooks.md`).
- A Routine (cron) can deliver its result to a Bot's chat through the `bot-chat:<profile>` delivery target.

`session_search` can read another profile's sessions, but on a gateway that serves several profiles only the default profile may do so (`user-guide/sessions.md`). An observer that runs as an ordinary Bot therefore cannot read other Bots' sessions by itself, so the plugin or the Novogent server has to give it the material. Hermes has no feed concept, so storing and showing posts falls to Novogent.

## Proposed split

In the Hermes-first order:

1. Search the Hermes plugin catalog (`hermes plugins search`) for an existing equivalent.
2. Novogent's Hermes plugin (`hermes-plugin/`, a skeleton with `/health` and `/capabilities` today) registers a `feed_post` tool and the hooks, and gives observers the material they read.
3. The Novogent company layer stores posts, reactions and their links to Tasks and Decisions as records, with [data](../../../.agents/skills/novogent/references/data.md) owning the tables and [api](../../../.agents/skills/novogent/references/api.md) the procedures.
4. Novogent builds the screen on every client.

A standalone Hermes plugin for any Hermes user would need its own store and its own way to show posts. That is a later option, not the first step.

A thread per topic with votes fits better than a flat timeline, and the person's votes set the order of the feed.

## Risks

- **Noise.** If a model writes a post after every task, the feed fills up and nobody reads it, which breaks plan principle 3 ("ask less of the person"). The rule that every post carries an action, together with daily digests, is the main defense.
- **Cost.** Every post is a model call. Observers need a budget and a cheaper model, and should work in batches, for example at night.
- **Loops.** Bots replying to each other can loop and multiply cost. The reply limits above bound this.
- **Prompt injection.** Session transcripts contain outside content such as web pages and email, and that content can try to steer an observer. An observer gets no write tool other than posting ([security](../../../.agents/skills/novogent/references/security.md) owns the review).
- **Overlap with Decisions and Reports.** Without a clear boundary, the same item shows up in two or three places. The rule that a post turns into a card, with no copy left behind, sets the boundary.
- **Drift.** Reactions written into a Bot's memory can, over time, push the Bot in the wrong direction.

## First step

Test the content before building a screen. On the company's own Hermes, the owner sets up a nightly Routine on the default profile. The Routine reads the day's sessions and Kanban cards, writes at most five posts and delivers them to a Bot's chat. After one or two weeks of reading, it is clear which post types are worth attention, and the screen design comes from that evidence. The experiment uses a real model, so it is paid, and the owner runs it on their own installation, not from this repository. The development Hermes with the fake model cannot judge whether the content is any good.

## Open questions

1. Who reads the feed: only the owner, the team, or Bots as well? If Bots read it and react, the design for cost and loops changes.
2. Should reactions flow back into a Bot's memory? If they do, the Bot learns, and the drift risk appears.
3. Where does the feed sit: as its own tab, or as a section of the Company overview (Merkez)? Starting as a section is the leading proposal.
4. What is it called? In Turkish, "Akış" clashes with flow control in chat. "Kulis" (backstage) is one candidate, and the English name is open.
5. Which phase? Posts link to Tasks and Decisions, so the company layer (plan phase 2) has to come first.
