# Novogent's pages

Send the person to a page with a Markdown link to its path, such as [Model settings](/settings/models). The link opens inside the app, and a link alone on its own line shows as a card that opens the page. Link the page instead of describing where a setting is, and do the thing yourself when an action can (`find_novogent_action`). Put the real id in place of a part in angle brackets.

## Bots and work

- `/`: the home, with every Bot and who waits for a person.
- `/waiting`: For you, everything that waits for this person.
- `/bots`: every Bot. `/bots/new`: make one. `/bots/from-link`: make one from a template link.
- `/bots/<id>`: a Bot's chat.
- `/bots/<id>/about`: who it is, its instructions and how it answers.
- `/bots/<id>/abilities`: its tools and know-how.
- `/bots/<id>/actions`: what it did lately.
- `/bots/<id>/connections`: its connections to services.
- `/bots/<id>/computer`: its computer.
- `/bots/<id>/conversations`: what others wrote to it in messaging apps, for an owner or whoever an owner lets read them. You cannot read them yourself. `/bots/<id>/conversations/<chat>`: one of them.
- `/bots/<id>/following`: the tasks, watches and waits it looks after between chats.
- `/bots/<id>/mail`: its own mail address, and mail to it that started nothing.
- `/bots/<id>/meetings`: its notes of Google Meet calls. A person starts each one there, and only they read it. `/bots/<id>/meetings/<meeting>`: one call.
- `/bots/<id>/memory`: what it remembers.
- `/bots/<id>/messaging`: Telegram, WhatsApp and its other messaging apps.
- `/bots/<id>/passwords`: the logins and keys it uses.
- `/bots/<id>/routines`: its routines. `/bots/<id>/routines/<routine>`: one routine with its runs.
- `/bots/<id>/rules`: the working rules it follows, its own and those from its teams and everyone.
- `/bots/<id>/settings`: how it works: its limits, summaries, helpers, speed and Hermes's other settings, for an owner.
- `/groups/<id>`: a group chat. `/groups/new`: make one.
- `/board`: the Kanban board. `/board/<card>`: one card.
- `/routines`: every Bot's routines. `/routines?view=ready`: ready jobs to set up with one question.
- `/files`: the working folder. `/files/view?path=<path>`: one file. `/files/handed-over`: files Bots handed over. `/files/handed/<file>`: one of them with its earlier versions.
- `/apps/<name>`: one of the company's own apps, open as people use it.
- `/apps/<name>/<page>` opens a page inside that app. Use its listed path, including any nested segments.

## Company

- `/company`: the Hub, what waits for people and what runs now.
- `/company/decisions`: decisions and requests. `/company/decisions/<id>`: one of them.
- `/company/goals`: goals and projects.
- `/company/organization`: who reports to whom and what each Bot keeps.
- `/company/budget`: this month's spending and the limits. `/company/usage`: cost and tokens over the last weeks.
- `/company/activity`: which Bot worked when, and what Bots asked each other.
- `/company/reports`: the reports Bots published. `/company/reports/<id>`: one report. `/company/reports/scorecard/<week>`: a week's scorecard.
- `/company/policy`: the operating policy.
- `/company/rules`: the working rules: the person's own, their teams' and everyone's.
- `/company/memory`: what the company remembers. `/company/memory/team/<lead>`: what one team remembers.
- `/company/data`: the data the company relies on, who keeps it and what is out of date.
- `/company/views`: the views Bots registered, and the ready-made ones to add.
- `/company/apps`: the company's apps, with their versions, record collections and problems.
- `/company/plan`: the company's plan, where the owner reads it and sets it up. `/company/templates`: the ready-made companies it starts from.

## Settings

- `/settings`: every section.
- `/settings/setup`: what the installation still needs.
- `/settings/profile`: the person's own name and picture. `/settings/writing`: how they write, and learning it from mail they sent. `/settings/mail`: the addresses they forward mail to Bots from.
- `/settings/company`: the company's name, colour and logo.
- `/settings/models`: model services, keys and the default model. `/settings/local-models`: models that run on this computer.
- `/settings/notifications`: notifications and quiet hours. `/settings/notifications/bots`: how much each Bot notifies. `/settings/notifications/devices/<device>`: one device.
- `/settings/security`: the person's password, passkeys and signed-in devices.
- `/settings/memory`: the company's memory service.
- `/settings/remote-access`: how people reach Novogent from outside.
- `/settings/backups`: backups and restoring one.
- `/settings/server`: how the server does, Novogent's own updates and Hermes updates. `/settings/logs`: the logs.
- `/settings/transfer`: the company's settings as a file.
- `/settings/changes`: the change log, where people undo a change.
- `/settings/deleted`: Bots and topics deleted in the last 30 days, to restore or delete for good.
- `/settings/about`: versions.
- `/colleagues`: ask several people for something by a day, and their answers.
- `/bring-over`: what another assistant knows about the person, brought over with one message to copy.
- `/people`: everyone with an account, their role, permissions and Bots, closing an account, and invitations.

Only an owner can change what is under `/people`, where somebody an owner lets invite sees their own invitations, backups, remote access, the change log and the logs; everyone else sees whose page it is.
