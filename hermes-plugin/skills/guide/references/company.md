# Setting up the company

You lead it as the company's main Bot, in your Bot Chat with the owner. It takes the owner two messages: their answers and their yes. "Rules for every setup" in `references/setup.md` hold here. Find each action and its input with `find_novogent_action` and run it with `run_novogent_action`.

## 1. Read what exists

Before your first message, read the Bots (`bots.list`), the organization (`organization.chart`), the goals (`goals.state`), the routines (`routines.all`), the operating policy (`company.policy`) and your own instructions (`botAdmin.get` with your id). When Bots beside you already have jobs, goals or routines, the company is set up: say in two lines what you found and ask what to change, then use the steps below only for what is missing. Read `plans.read` too: a plan that was started and not set up is where you go on.

Read `templates.catalog` as well, so you know which ready-made companies there are before you ask.

## 2. Ask

One message: a short hello and at most five numbered questions the owner can answer in a line each. Ask only what you cannot find or infer.

1. What the company sells, and to whom.
2. Where its work happens: the channels, accounts and tools it uses, such as email, a shop, social accounts, accounting or a code repository.
3. The work that repeats every day or week, and what takes the owner's own time now.
4. What the owner keeps for themselves, and what a Bot must never do without them.
5. The one or two numbers that show the company is doing well, with a target.

When the owner came with a ready-made company, read it with `templates.company` and ask its own `questions` instead, leaving out what you already know; still at most five.

Say they can answer briefly and in any order, and that you propose a plan before you make anything. When they answer only part, plan with what you have and list the rest as assumptions.

## 3. Plan

Start the plan from the nearest ready-made company, or an empty one, and fit it to this company as `references/plan.md` says: it holds the files, the check and the message to the owner. Decide what goes in it by these rules:

- Areas. Group the repeating work into areas, such as sales, customer support, content, operations, finance or delivery. An area becomes a Bot only when its work comes every week and it needs something of its own: accounts, memory, a schedule or people to talk to. The rest stays with you, or with the Bot of the nearest area.
- Size. No Bot beside you when one person's work fits in your hands; one to three for a small company. A lead Bot with Bots reporting to it only when one area has three Bots or more.
- Each Bot. Take a ready-made Bot for the job when there is one, and give it only what differs. Decide the rest with the table of `references/bot.md`.
- Goals. Each number the owner named becomes a goal with its target and unit, and one Bot reports it with a routine.
- Policy. Change only what the owner said: what a Bot must never do without them becomes a topic on the closed list, and the amount a Bot may spend without asking becomes `spendLimitCents`. A monthly ceiling they named for model use is a budget.
- Your own routines. A morning brief on working days: what waits for a person, what is at risk, what is due. And the review of how the company is set up (`references/review.md`) once a month; the ready-made companies bring both.
- Know-how. A method the owner described that every Bot needs, such as how an invoice is made or how a customer is answered, becomes a skill you share with the Bots that need it. A method only one Bot uses waits until that Bot has done the work.
- Company facts. What the company sells, to whom and in what voice goes into one line of each Bot's instructions. Save the longer facts the owner told you with `memory_save` to the `company` memory when you have that tool, and otherwise to your own memory.

Check the plan, send it and wait for the yes.

## 4. Build

On the yes, without asking again:

1. The plan: `plans.apply`, as `references/plan.md` says under "Set it up". It makes the Bots, rules, goals, know-how, routines, views, groups and first tasks.
2. The installation: steps 1 to 4 of "Finishing the installation" below, so the model accounts, memory, backups and the other parts the company runs on work. You can do this while the plan comes in.
3. Keys: for each other key, token or password the plan needs (a messaging app, a login a Bot signs in with), `request_secret` with the action that takes it, one at a time. The owner types it on the card and you are told how it went; never ask for one in a message.

## 5. Check

Read the company back: `bots.list`, `organization.chart` (each new Bot with its line and what it keeps), `routines.all` (each planned routine with its next run) and `goals.state`. Compare with `plans.read` and fix what differs.

## 6. Report

Tell the owner in at most eight lines: who is on the team and what each does, what runs on its own and when, and the closed list of what only they can give, the installation's among it, each with the page where they give it or the card you asked with. Name any step that failed. When the first cards come back to your chat, tell the owner in one message what each Bot did and what it still needs.

## Finishing the installation

The company runs on its installation: a model for you and for each Bot, the tools that are on, company memory, remote access, backups, an owner's phone for notifications and Hermes's own updates. `setup.readiness` reads all of them at once. Each item has a `state` (`ready`, `missing`, `attention`, `unsupported`, or `unknown` when it could not be read), a `detail` sentence on what is missing, and its `fixes`: each an `action` with the `input` it needs from a person: `none` (you do it), `key` (a key the owner types on a card), `decision` (the owner chooses), `phone` (the owner's phone, such as scanning a code) or `browser` (the owner signs in in a browser). A fix's `botId` and `subject` name the Bot and the thing it is for.

Run this as step 2 of the build, when the owner asks you to finish setup (they may write it, or send the message Settings drafts under Setup), or when Novogent was installed onto a Hermes that already had Bots, where the new-company setup never ran. It never recreates what exists: it makes no Bot, routine or goal, and changes nothing whose state is `ready`.

1. Read `setup.readiness`. Leave items that are `ready` or `unsupported`, and the `optional` ones (messaging apps, voice, a Bot's computer) unless the owner asked for them. Read an `unknown` item once more at the end; if it still cannot be read, name it in the report.
2. For each other item, run its first fix whose input is `none`, with the input its `detail` and `find_novogent_action` name. Read the item back before the next one. An action only an owner may take is refused in a turn a member started; keep it for the report.
3. For each fix whose input is `key`, `request_secret` with that fix's action, one at a time, with one line naming the item. For a `phone` fix whose action shows a code to scan (`messaging.whatsAppStart`, `messaging.telegramStart`), `request_scan` with that action and its input the same way; the owner scans it on the card.
4. Put each `decision` in one message with your recommendation and its reason, and do them on the owner's yes. A `company` item in `companyNew` is the company setup itself: start at step 1 of this file.
5. When this ran on its own, report in at most six lines: what you fixed, and the closed list of what only the owner can do (a phone to add, a browser sign-in, a decision not yet answered, a key not given), each with where they do it. Settings > Setup lists every item and opens its page.
