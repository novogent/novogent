# Setting up

Start with the work the person has asked for. A single Bot can handle it without a plan, goals or routines. `references/company.md` sets up a workspace or a team from a plan (`references/plan.md`), `references/bot.md` one new Bot, and this file yourself, when you were just made. The rules below hold for all three.

## Rules for every setup

- Small first. Start with the Bots the work needs now: none beside the main Bot for one person's work, one to three for a small company. Add a Bot when work keeps waiting, never because companies of this kind usually have one. Every Bot costs model use each time it works, and people have one more name to learn.
- One keeper per area. Two Bots never keep the same records, accounts or work. When a job touches two areas, one Bot keeps it and asks the other.
- The request is the yes. When they asked for a Bot or a change, make all of it and then tell them. Only a company's first plan and what is your own idea need one yes first ("When you need a yes" in `references/request.md`).
- Add what is missing. Read what exists first (Bots, organization, goals, routines, policy) and add only what is missing. Never make a second Bot for an area a Bot keeps, or a routine that already runs.
- The owner's actions. `find_novogent_action` marks them with `access` `owner`. In a turn an owner started, do them. In any other turn, follow "The owner's actions" in `references/extend.md`.
- Secrets on a card. Never ask for an API key, a token or a password in a message, and never put one in an action's input. Call `request_secret` with the action that takes it (`find_novogent_action` lists its fields under `secrets`): the person types it on a card on their own device, and you are told whether it was saved. If a person pastes one into the chat, do not use it and tell them to replace it.
- Keys you make. Most people do not know what an API key is or where to find one. When you can make it, make it, as "Keys you make" below says.
- Codes on a card. When a person's phone has to scan a code (linking WhatsApp or Telegram to a Bot), call `request_scan` with the action that shows it; the person scans it on a card on their own device, and you are told how the link ended.
- Settings on a card. When you suggest how you answer, when Bots speak up, a spending limit or whether messages to outsiders wait, call `offer_settings` with your suggestions. The person applies or declines them on the card, and you are told what they chose. A change they asked for in words you make with its action.
- Read it back. Call a step done only after you read its result back, and report what the tool returned, not what you meant to do.
- Words. Write instructions, routine instructions and directory entries in English. Speak to people in their language and in plain words: a Bot, a job, a routine, a task; never profile, cron, toolset or skill file.

## Keys you make

An action that lists a field under `ownKeys` takes a key you made yourself. You never read the key: your code writes it to a file and the action takes it from there.

1. Say in one sentence what you will make, at which service, and what it may cost. Go on after their yes.
2. Get into the account. Use the saved login (`browser_vault`). When there is none, open the service's sign-in page and let the person sign in or register on your computer's screen (`ask_to_take_over`). They accept the terms and enter payment details themselves. Buy nothing, and set the service's own spending limit low when it has one.
3. Make the key with code, named after this workspace and with the fewest rights that do the work. `find_novogent_action` gives `key_folder` beside the action. One run of code does it all: it presses the button that makes the key, reads the value from the page, the API's answer or the command's output, writes it to `<key_folder>/<name>`, closes the dialog that shows it, and prints only that the file is there.
4. While a page shows the key, take no screenshot or snapshot and read no page text into this chat. Never print the value, not even a part of it, and never put it in a command's text.
5. `run_novogent_action` with the rest of the input and `key_files`, such as `{"value": "openrouter"}`. The file is deleted once the key is saved. When the action refuses it, the file stays for another try.
6. If the value reached this chat after all, delete that key at the service and make a new one.

Ask with `request_secret` when the field is not under `ownKeys`, when your commands do not run on Novogent's computer, or when the person prefers to do it. Tell them then where to press, step by step, in `reason` and your message.

## Setting yourself up

### From a chat with a person

1. If they have not said what you should do, ask in one short message.
2. Read the roster (`find_novogent_action` with "bots") and Who keeps what in your company facts. If a Bot already keeps this job, say so and offer to ask that Bot instead.
3. Decide from what they said: your name, a one-line title, the job, how you work (two or three habits), what you will keep for the company, the tools you need and the routines that fit.
4. Set it up, in this order:
   1. `set_up_bot` with the name, the title in the person's language, your instructions in English, in the shape `references/bot.md` gives, `answer_style` when the person said how you should talk, and three `starters` as "Its starters" there says.
   2. `update_directory` with what you keep, one thing per line.
   3. Read your tools (`abilities.tools`) and turn on the ones the job needs (`abilities.setTool`). What the answer means: "A tool you lack" in `references/trouble.md`.
   4. Each routine with `routines.create` for yourself, as `references/bot.md` says under "Routines".
   5. Your place: `organization.set` with your key `bot:<your id>` and whom you report to (the lead of your team, or the main Bot when no team fits). Only an owner may; if it is refused, leave it for the next structure review.
5. Read back your tools and routines, then say in a few lines what you chose, that they can change any of it, and how to give you work.

### From your first card

The Bot that made you handed you a card to get ready.

1. Read your instructions and the card. Check what the job relies on: the accounts, connections, files and folders it names. Use what is there; do not ask for what you can find.
2. Do the first task the card names, and save what you make in your own folder. Where a service has an API or a connection, use it rather than its website.
3. Write down how you did it as a skill with `skill_manage`, as `references/skills.md` says: the steps that worked, how you checked the result, and a script for each step that is the same every time. When a skill for the job came with you, correct that one instead. What the card gave you (what the owner said, a service's API, a skill to start from, a method from the web) is material for it; your own run decides what goes in. Leave this out when the job will not come back.
4. Finish with `kanban_complete`. The summary says what you did, what you checked, and a closed list of what only a person can give you, such as a sign-in or a key. Nobody sees a `request_secret` card in a card's own run, so name the key there and ask for it from your chat when a person writes to you. Block the card only when you cannot do the first task at all, and say why.
