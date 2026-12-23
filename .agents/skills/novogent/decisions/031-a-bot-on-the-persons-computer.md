# ADR-031: A Bot works on a person's computer through the desktop app

> Status: Accepted
> Date: 2026-12-23
> Basis: A Bot on the workspace's server should be able to work on the computer its person sits at, and a workspace must be able to forbid every place but one. Both are remote command execution reached through a server several people share ([ADR-004](004-minimum-verification-with-audit-and-undo.md), [ADR-007](007-server-only-connection-through-the-installed-gateway-client.md), [ADR-029](029-access-to-each-bot-per-person.md)).
> Evidence: Source review of Hermes 1.0.8 and the working tree, and runs against the development Hermes with made-up computers. Slices 1 to 3 are built, the rule, the two ends of the connection and the server between them; slices 4 to 6 are not, so no Bot can work on a person's computer yet. "Implementation and evidence" names the tests and "Not verified" what nobody has observed

## Context

Hermes can run a Bot's `terminal`, `read_file`, `write_file`, `patch` and `search_files` calls on the computer of a connected client (`device="user"`). Its own desktop app serves one person per connection. Novogent's server is one client for many people, so the same feature could send one person's command to another person's computer.

Some workspaces have the opposite need. Services can link accounts by network address, device or browser, and one command, download or page opened from a second computer can do harm that no undo repairs. Most workspaces do not need this, so it is a choice.

Included: commands and file tools on macOS, Windows and Linux through the desktop app, the consent, the record, and a workspace rule for where Bots may work. Excluded: screen control, transfers by connectors, background commands on the person's computer, and phones.

Facts below are marked **[source]** (read in code), **[observed]** (run) or **[inferred]**. Hermes paths are relative to its checkout.

### What decides the design

- One connection holds one device. `declare` replaces the connection's device and moves all its sessions to the new one (`gateway/user_device_bridge.py:127-166`) **[source]**. One connection cannot offer different computers to different sessions.
- A session has one device: that of the last declaring connection that attached to it or submitted in it (`:97-102`, `:226-257`). A session without one adopts any attached viewer that declared a device (`:260-279`) **[source]**.
- Novogent holds one gateway connection per Bot and Hermes home, shared by every person ([hub.ts](../../../../packages/hermes/src/hub.ts), `HermesHub`; [connection.ts](../../../../packages/hermes/src/connection.ts), `BotConnection`) **[source]**. If it declared a device, every chat of the Bot would get that computer.
- A second connection to the same Bot is possible. Two parallel `gateway attach` runs for one development Bot opened two connections to one gateway, each declared its own device, and both stayed open **[observed]**. With two connections on two conversations of one Bot, each conversation's calls reached its own connection alone, and a third conversation's reached neither **[observed]**.
- A request goes only to the connection that holds the route, and only that connection may answer, while it is attached to the session (`gateway/session_server_requests.py:74-88`, `:128`) **[source]**.
- A request names the profile, session and device. It names no person, turn or message, and the route outlives the turn and the connection (`user_device_bridge.py:9-15`, `:69-94`) **[source]**. Hermes alone therefore cannot tell whose turn asks.

Safe routing per person needs no change in Hermes. It needs one extra connection per conversation with a computer, conversations only that person reads, and Novogent's own check of the turn on every request.

### What Hermes sends

| Request (`tui_gateway/contracts/server_requests.py`) | Content and limits **[source]**                                                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `device.authorize`                                   | Tool, summary up to 500 characters, detail up to 1,000,000. Hermes waits 600 s for a grant.                            |
| `device.exec`                                        | Grant, command, stdin, folder, timeout of 1 to 86,400 s (180 by default). The contract caps neither command nor stdin. |
| `device.cancel`, `device.release`                    | An execution ID, or a grant.                                                                                           |

One `device.exec` gives one answer at the end; nothing is streamed. File tools are shell scripts sent the same way (`terminal_backends/device.py`). Requests are not replayed after a reconnect. When the connection closes, the wait ends as interrupted within about 0.25 s, and the server cannot know how far the command got. A background command starts in a process group of its own, so killing the command's group does not end it (`terminal_backends/process_registry.py:880`). Approvals apply to a device command, but Novogent's default mode `off` lets all but Hermes's hard floor and deny rules through (`approval/gate.py`) **[source]**.

## Decision

### Where Bots may work

The rule has a row of its own, `work_place`, owned by [work-place.ts](../../../../packages/api/src/company/work-place.ts), and a value in words, so a third value needs no rewrite. It is no field of the operating policy: `company.setPolicy`, templates and plans therefore cannot carry it.

| Value              | On screen                            | Meaning                                                           | Built   |
| ------------------ | ------------------------------------ | ----------------------------------------------------------------- | ------- |
| `people` (default) | The switch is off                    | No rule. With slices 2 to 5, each person is asked once per Bot.   | Yes     |
| `one`              | Bots work only on their own computer | Only the computer of the workspace's primary Hermes installation. | Yes     |
| `workspace`        | Only on the workspace's computers    | No person's computer. Paired machines and command places stay.    | Planned |

Until slices 2 to 5 the page has a switch, and no text mentions people's computers, because nothing else would obey the third value. `workspace` is then what an owner uses to forbid people's computers and nothing else, and it takes the same path as `one` in every device check.

- **Who changes it.** Only an owner, signed in, on their own device. `company.setWorkPlace` is a procedure of its own, guarded by `onOwnDevice("/company/policy")`, so a Bot can neither call it nor ask a person to allow the call ([own-device.ts](../../../../packages/api/src/access/own-device.ts)). `company.undo` refuses a Bot for it as well.
- **What Bots read.** The plugin tells each chat once that the rule stands, and once that it was lifted, from the same file its check reads (`tell` in `work_place.py`). The operating policy's prompt section stays as it is, so the note and the check cannot disagree.
- **Place on screen.** The switch is in the Safety group of the operating policy page (`/company/policy`) and saves by itself. Settings, Server and each Bot's Computer page state the rule in force and link to it.
- **The record.** The change log holds who changed it, both values and what the owner was shown. Undoing a change that turned the rule on turns it off. Turning it on always goes through the preview, so a change that turned it off has no undo.

### Turning the rule on

`company.workPlaceEffect` reads what the rule will stop, and a sheet shows it before the owner turns it on. The answer carries a digest, which `company.setWorkPlace` requires. If the list changed meanwhile, the change is refused and the sheet shows the new list. It names:

- Bots whose commands run in a refused place, with the place;
- Bots on paired machines, with their active routines and open cards, or that the machine did not answer;
- Bots whose browser is a cloud service or an outside browser;
- SSH machines saved for Bots;
- Bots without Novogent's plugin, whose commands and browser the rule cannot stop;
- Bots whose place or browser could not be checked;
- a proxy, which is shown and never blocked.

Slices 2 to 5 add people's computers in use now and chats that already mention one.

The rule reaches Hermes before the database records it: the server writes the file, then the row and the change log entry, and puts the earlier file back when the record fails. A Hermes that cannot take the file leaves the rule as it was. Ending the rule records it first; while Hermes cannot take that, its Bots go on refusing, and the page says so. The server writes its own part of the file again whenever it takes the plugin's channel.

Several installations can use one Hermes, each with its own database. The file therefore lists every installation that has the rule on, by the ID its database gave the primary Hermes (`hermes_installation.id`), and the plugin refuses while the list has an entry. A server adds or takes out only itself, so neither its start nor its owner's switch ends another installation's rule. A file that names nobody or cannot be read counts as somebody else's rule and stays. While such a rule holds, the policy page, Settings, Server and each Bot's Computer page say so, also when the workspace's own switch is off, and an owner can remove it on the policy page. The change log records that, and an installation still in use there sets its rule again when it next takes the channel.

The switch never reads as kept while Hermes does not have the rule. `company.workPlace` compares the database with the file in both directions, and the same pages warn when the rule is on here and missing there, when it is off here and still there, or when Hermes cannot be read. The server that holds the channel also compares them at its regular check of the channel, a few seconds apart, and puts its own part right (`keepWorkPlace`); no read writes. That covers a lost file and one changed by hand.

Putting the rule back does not undo what another installation's owner just removed. Only the server that holds the channel can remove or put back a rule, so while the remover's server holds it the removal stands. Once this server takes the channel it runs these Bots, and its own owners' rule applies; the remover's page said so before the removal. The alternative, a mark in the file that keeps the rule off, would let an owner of one workspace end a strict rule of another for good. Until then the page here says that the rule is on but not held, and what to do: stop the other Novogent, or turn the rule on there.

Turning the rule on also takes every person's computer away: the server sends `device.cancel` for running commands, declares `{mode: "off"}` on each device connection and closes it. The link itself stays open and says the new rule at once. A closed link could not carry the cancel, and the app would learn of the rule only from the silence that follows. A link gives no right by itself, since every request reads the rule again.

Nothing is moved: a Bot whose commands ran in a sandbox is stopped with the reason and is not placed on the server, where it would reach the server's files. Its owner moves it on its Computer page. Turning the rule off starts nothing by itself.

A chat that never had a device never mentions one, because none is declared. A chat that had one keeps the tool parameter and the prompt text after the withdrawal, by Hermes's design, until its gateway restarts; the call is refused. `session.close` would clear it but is refused on the shared gateway **[source]**. The restart clearing it is **[inferred]**, since routes live only in memory.

### What "one computer" covers

The computer is the one of the primary installation. A module of Novogent's Hermes plugin, [work_place.py](../../../../hermes-plugin/work_place.py), checks each tool call in `pre_tool_call`, which Hermes runs before it chooses a device (`tools/calls.py`) **[source]**. It reads `novogent/work-place.json`, which the server writes. Hermes runs the check only for a profile that has the plugin on. No file means no rule. A file that cannot be read, or a place that cannot be determined, means refused.

| Way out                                                               | Exists today **[source]**                                                                               | With `one`                                                                                                                                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A person's computer (`device="user"`)                                 | Refused by Novogent's connection with `-32601`                                                          | Refused by the server's connection and the plugin; by the desktop too from slice 2                                                                 |
| SSH, Modal, Daytona, Vercel or a plugin's place for commands          | `computer.setCommandPlace`; a Bot may only move into a container                                        | Not selectable; the plugin refuses command and file tools when the resolved place is not `local` or `docker`                                       |
| A container                                                           | Same procedure                                                                                          | Allowed when its daemon answers on a local socket; a daemon over `ssh://` or `tcp://` is refused, and so is Podman's virtual machine outside Linux |
| Saved SSH machines (`device="<id>"`, `tools/user_device/machines.py`) | Nothing in Novogent stops them                                                                          | Refused by the plugin for every value but `agent`                                                                                                  |
| Cloud browser (`browser/session_cloud.py`)                            | Hermes picks one by itself when it finds a key, and with a Browser Use key even when no provider is set | Refused at the call when a provider or such a key resolves                                                                                         |
| An outside browser (`browser.cdp_url`)                                | A Bot cannot set it through Novogent                                                                    | Refused, a loopback address too, since it may be a tunnel                                                                                          |
| Paired machines, and work handed to one                               | The owner can disconnect; plugin and server check the company's authority on every turn and tool call   | The server gives them no authority. Their Bots take no turn, card, routine or message, and no new machine is paired                                |
| Agents outside the workspace (`a2a_*`, peer gateways)                 | Messages to a peer are refused (ADR-029)                                                                | `a2a_*` refused as well                                                                                                                            |
| `web_extract`                                                         | Every extract provider is a service or server of its own                                                | Refused; the Bot opens the page in its own browser                                                                                                 |
| `web_search`, `x_search` and a model's own search                     | No block                                                                                                | Allowed. **Not covered:** the service may open pages from its servers                                                                              |
| Connections (MCP) and messaging services                              | On or off per Bot                                                                                       | Allowed. **Not covered:** the service acts from its own servers                                                                                    |
| An outbound proxy or VPN                                              | `*_PROXY` reaches Hermes from the server's environment                                                  | Shown when set, never blocked: it can be the network the workspace needs. **Not covered:** which address a service sees                            |
| A command that itself opens SSH, a proxy or a remote browser          | No block                                                                                                | **Not covered:** a command can do whatever its user can                                                                                            |

A paired machine counts as another computer even if it is the same one, because a forwarded connection looks local. A paired home without a valid authority already stops itself, also while it cannot reach the server (`hermes-plugin/authority.py`). A command already running there is stopped only while the machine is connected.

`process_manage` may still list and end what an earlier command left running in a refused place.

With the rule off, two of these ways out stay open by Hermes's own design and Novogent does not change them: a key alone turns the cloud browser on, and every Bot can use a saved SSH machine.

The plugin check is a guard, not a sandbox. A Bot that runs commands as the server's user can edit the file or Hermes's settings.

The page therefore promises this and no more: "Novogent gives Bots no other computer, no remote sandbox and no cloud browser. Search services, connected services and a proxy use their own addresses, and a command can still connect elsewhere." Beside a container it says: "Uses this computer's internet address, but has its own browser and looks like another device." A Bot's browser on the server also has its own profile, not the person's.

### Whose computer a turn may use

The default is none. A turn gets a computer only when all of these hold: the conversation is read by one person, that person's message alone started the turn, they sent it from the desktop app on that computer, they still hold `message` on the Bot, and the computer is linked.

| Turn                                                                      | Computer                                                                |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Own main conversation or own topic, sent from the app                     | The computer it was sent from                                           |
| Same person, from a phone, a browser or a voice call                      | None                                                                    |
| Queued message                                                            | Its own, once its own turn runs; the mark ends 30 minutes after sending |
| The same person steers a running reply                                    | The turn keeps the computer it started with, or none                    |
| Messages of several people joined in one turn, or a second person's steer | None                                                                    |
| Topic or group shared with chosen people                                  | None, for whoever wrote: the answer and the files are read by all       |
| Routine, card, webhook, loop, goal, hidden or automatic turn              | None                                                                    |
| Another Bot's message or question                                         | None, also when the same person is behind it                            |
| Messaging app, group on a platform                                        | None                                                                    |

A helper the Bot starts within such a turn uses the same conversation and ends with it. Any request whose session the server cannot match to the marked conversation is refused.

### The path of a request

1. **Link.** For each signed-in workspace the desktop's main process opens `devices.link`, an oRPC stream over that workspace's own session, as [follower.ts](../../../../apps/desktop/src/main/follower.ts) already calls the API. The server binds the link to workspace, account, sign-in session and a random computer ID made per app and workspace; the app says that ID, the rest comes from the sign-in. A second link of the same four takes the place of the first, and an account has at most 20. `whileAllowed` ends it with the sign-in or the access.
2. **Mark.** When the person sends a message, the page asks the preload for a mark. The main process gives one only after a press in that window, for one Bot and conversation: 32 random bytes, usable once. The page passes it with `bots.send`. The server looks for the link among those of the sign-in that sends the message, has it confirm the mark (`confirm`, 5 s), and ties the mark to the submission ID it creates. A mark counts as used from the moment it arrives. It opens work for 30 minutes after sending; a grant given in that time holds for its turn, at most four hours after sending. A message whose mark is not confirmed goes as one from a browser does.
3. **Device connection.** `packages/hermes` opens a separate connection for a computer on a conversation, declares that computer, and attaches it before the message is submitted. Hermes gives a turn the computer that was attached last when the turn began. The turn keeps it, and one attached later is only for the turn after (`bind_turn`, `gateway/user_device_bridge.py`) **[source]**. A message that waits behind a turn of another computer therefore has its own attached ahead, beside the one in use, which goes when its turn ends. A conversation has two connections only for that time, and step 4 refuses each one the other's turn. It declines every request that is not `device.*`, and it follows no events for the page. It ends with its socket and never comes back by itself. The shared connection never declares. The device ID it declares is random and made anew each time a computer is put on a conversation, so no two workspaces, accounts, Bots, computers or conversations share one, and the app's own ID never reaches Hermes. Hermes withdraws an ID from every chat that has it, whichever connection says so, and moves those chats to the next connection that declares it (`gateway/user_device_bridge.py:141-157`) **[source]**. Two accounts must never share one, and with one ID for two conversations the end of the first would take the computer from the second.
4. **Check on the server.** For every `device.*` request, one function in `packages/api/src/devices/` requires: the rule is `people` in the database, the session belongs to that person, the running submission is the marked one and theirs alone ([turn.ts](../../../../packages/api/src/company/turn.ts), `confirmedSubmission`), the right stands, and the link is the one that issued the mark. Everything is read again for each request. Anything unknown is refused with `4403`. While a computer is on a conversation, the same reads run at every change of access or of the rule and every 5 s, so an end also reaches a command that is running: the server cancels it on the computer and refuses Hermes. It then sends the request to that one link; there is no broadcast and no fallback to another computer.
5. **Check on the computer.** The main process repeats what it can know alone (next section), runs the command and answers through `devices.answer`. Hermes receives the result.

Requests stay under 8 MiB and output keeps its last 1 MiB, below the 10 MiB a signed-in call may carry. Larger requests are refused with `4500`. Commands pass server memory and are not stored there. A link holds at most 16 MiB or 64 messages its app has not read; past that a request fails, and a link whose app reads nothing for 30 s ends. A command is given up 20 s after its own timeout and then cancelled on the computer.

Links, marks and grants are only in memory, and grants only as SHA-256. After a restart of the server none is left, and a turn that outlived it gets no computer.

**What the server knows of the sender.** Nothing it holds tells the desktop app's sign-in from a browser's. It relies on the link: a mark counts only when a link of the same sign-in, named by its random computer ID, confirms it. Somebody who already holds a person's session, or a script in the page, can therefore open a link as a made-up computer and mark that person's messages. They gain the commands of turns they start themselves and can answer them with lies. They reach no other computer, because another link confirms only marks it issued.

Rejected: declaring on the shared connection, which serves one computer to all chats; a direct connection from the desktop to Hermes, which breaks ADR-007 and gives a client a gateway ticket; the web page as relay, which puts server-supplied content into the execution path.

### Consent and refusal on the computer

Novogent keeps Hermes's meaning: asked once per Bot, then on, with a switch to turn it off. ADR-004 prefers record and undo over approval, but a command on a person's own computer has no general undo and the person never gave the workspace that computer. One question per Bot is the smallest exception. Asking per command is rejected, because people learn to press Allow.

- The main process draws the question as a system dialog. It names the workspace's address from its own settings, the Bot, and the first command. Bot name and command come from the server and are shortened and stripped of control characters. "Don't allow" is the default button and is kept as Off, so a Bot cannot ask again and again.
- A yes is stored for workspace address, account ID, Bot ID and this computer, in the app's data folder. A changed address or account starts without consent. Each Bot is separate.
- The switch, the list of Bots and "Stop everything on this computer" are in a window the app serves itself and in the tray menu. The web page may only ask to open that window. No channel lets the page, a frame or the server read a grant or turn anything on.
- `device.authorize` returns a grant the main process makes. It holds for one turn, one conversation and one mark, and at most four hours. An unknown, expired or foreign grant is refused.
- The main process keeps no "allowed" answer about the workspace's rule. Each link must begin with the rule, and the server repeats it every 10 s. No link, no rule yet, a rule other than `people`, or 30 s of silence means refused, and running commands are killed. An offline desktop therefore runs nothing, whatever it held before.
- When the main process sees `workspace` or `one`, it deletes every stored yes for that workspace. If the server later says `people`, each Bot is asked about again, so a server that lies about the rule still meets the dialog.

### What a command gets

| Subject                    | Choice                                                                                                                                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User and folder            | The person's own user, starting in the home folder. No elevation; a password prompt has no terminal and fails.                                                                                                                                                                      |
| Shell                      | `bash` on macOS and Linux. On Windows Git Bash, never the Linux subsystem's. Without one the computer is not offered.                                                                                                                                                               |
| Environment                | A short list: path, home, user, locale, temporary folder, display and the system variables Windows needs. Nothing else of the app's environment. A login shell can still load what the person's profile files set.                                                                  |
| Description sent to Hermes | Constant and neutral: system family, architecture, shell, and `~` as the home and starting folder. Host name and user name stay empty and the version is only the family's name, because Hermes puts them into the prompt before anybody consented (`agent/user_device_prompt.py`). |
| Processes                  | Each command has its own process group, killed at its end, on timeout, cancel, lost link or Off. The plugin refuses `background=true`.                                                                                                                                              |
| Protected paths            | None is promised. File tools are shell scripts, so a list of paths would not hold. The app's own data folder is readable to its user as well.                                                                                                                                       |

macOS asks the person itself before protected folders open, in Novogent's name. On Windows a process that detaches from its parent can outlive the command; on macOS and Linux one that starts its own session can. The app ends what still carries the turn's marker in its environment and reports that this is best effort. The cost is that a Bot cannot leave a server running on the person's computer in this version.

No real folder needs declaring. With `~` as the starting folder, `write_file` and `patch` ask the computer for its home first, and `read_file` and `search_files` run after `cd ~`; both hold for `~/notes.txt` and `notes.txt` and for all three systems **[observed]**, with made-up answers. Without a starting folder Hermes takes `notes.txt` for `/notes.txt` **[source]**.

### The record

- **Chat.** The step shows "On your computer" with the command or file, the exit state and the output, like any step. Hermes keeps it in that conversation, so the model provider receives it. Novogent opens that chat to nobody else, owners included. A Bot whose commands run on the server itself can still be asked to read it there, as ADR-029 says of every chat ("What rights do not contain").
- **Desktop.** The app's window lists what ran since it started: time, Bot, command, result. The list is in memory only, as [ADR-019](019-phone-keeps-only-the-chat-list.md) keeps message content off the disk. A tray mark shows while a command runs.
- **Change log.** It records that a person allowed or turned off a Bot, that a turn used their computer, and each change of the rule. Owners see who, which Bot and when, and no command, path or output.
- **Never logged by server or app:** commands, stdin, output, file names, marks, grants, attach tickets.

### Lifecycle

| Event                                          | Result                                                                                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-out, revoked access or right, deleted Bot | The link or route closes at once; running commands are killed. A session ended elsewhere is noticed within 5 s while a computer is on a conversation, and within 30 s otherwise. Consent stays only for the same account. |
| App closes or crashes during a command         | On quit the app kills it. After a crash the process group may run on. The Bot is told the result is unknown, and nothing is sent again.                                                                                   |
| Network drops                                  | The command is killed within 30 s and the turn is told. The next message links again.                                                                                                                                     |
| Several desktops of one person                 | Each has its own ID, consent and link. The one the message came from is used, never another.                                                                                                                              |
| Several workspaces in one app                  | One link, session, ID and consent list each. Links share no state but the executor.                                                                                                                                       |
| The Bot already runs on this computer          | Nothing is offered. The app compares the Hermes installation identity of the Bot's home with those on this computer, not the workspace's address.                                                                         |
| A paired home                                  | Not offered until slice 6. Its gateway client runs beside that Hermes, so the server needs typed peer operations; the check in step 4 stays on the server.                                                                |

### Hermes's executor

Hermes is MIT licensed, so copying with a notice is allowed. `executor.ts` (187 lines: spawn, output tail, timeout, kill) is copied into `apps/desktop/src/main/device/` with an entry in [THIRD_PARTY_NOTICES.md](../../../../THIRD_PARTY_NOTICES.md), because its limits match what Hermes's backend expects, and then changed to kill the group at the end. Finding the shell is copied in part. Authority, consent and environment are written anew: Hermes takes consent from its renderer over IPC, grants for 12 hours and removes variables by name, none of which fits a page the server supplies.

### Out of scope

- Screen control. `computer_use: false` is declared. It needs a separate driver and shows everything on the screen. Lost: work in programs without a command or file interface.
- Transfers by connectors. They run the Hermes command on the person's computer (`tools/user_device/transfer.py`), which Novogent's app does not install. Lost: sending a large local file straight to a service. File tools still read and write.

## Threats

| Attacker                                    | Path and effect                                        | What stops it                                                                                       | What remains                                                                             |
| ------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Another person of the workspace             | Writes to the same Bot to reach a colleague's computer | Private conversation, marked submission and link checked per request; shared conversations get none | A defect in that one function; hence the adversarial test                                |
| A signed-in person forging IDs              | Sends another person's session, Bot or computer ID     | The server takes them from the link, never from input; a mark works once, on its own link           | None known                                                                               |
| Someone with a stolen session               | Opens a link as a computer                             | It can only confirm its own marks and answer turns it started                                       | They can already read and write the person's chats, and can answer such a turn with lies |
| Text the Bot reads (prompt injection)       | The Bot runs a harmful command in an allowed turn      | Consent per Bot, only in turns the person starts there, stop from the tray                          | **High.** An allowed Bot can do what the person's user can; approvals are off by default |
| A compromised server                        | Sends its own commands                                 | Needs a stored yes, a fresh mark and a live turn; cannot turn consent on                            | It can act for an allowed Bot in the turn the person started, for up to four hours       |
| The web page, a company app or a Bot's page | Tries to turn consent on or run something              | No channel for it; frames get no preload; a mark needs a press                                      | A script in the page can take a mark on a press and send a message as the person         |
| Another program on the computer             | Edits the consent file                                 | File permissions                                                                                    | It already runs as the person                                                            |
| The model provider                          | Learns about the computer                              | Neutral description                                                                                 | It receives commands and output, as for any step                                         |
| A Bot under `one`                           | Gets work done elsewhere                               | Server, plugin and desktop refuse                                                                   | A command can open its own connection; the plugin's file can be edited                   |
| A forged or late request under `one`        | A command after the rule was turned on                 | The server sends none; the desktop refuses without a fresh `people`                                 | At most 30 s of a command already running on a desktop that lost its link                |

## Alternatives and consequences

| Option                                                                                                                                        | Benefit                                             | Cost or reason not selected                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| One extra connection per conversation with a computer, a second only while a message from another computer waits, checked per turn (selected) | Works with Hermes as it is; one owner for the check | About 1.5 s of processor time per attach, more connections, and none in shared conversations         |
| A Bot profile per person                                                                                                                      | Hermes's own rule would be enough                   | Splits one Bot's memory, chats and settings ([ADR-008](008-a-bot-is-a-profile-with-one-bot-chat.md)) |
| Hermes names the submission in each request                                                                                                   | Removes one lookup                                  | Not in 1.0.8; worth proposing to Hermes, not needed                                                  |
| A Hermes on the person's computer, paired                                                                                                     | Exists today                                        | A second Bot home for each person, and always on                                                     |
| Two separate switches in place of `workPlace`                                                                                                 | Smaller names                                       | Allows combinations that contradict each other                                                       |

Accepting this record authorizes a new flow of user data, from a person's computer to the server and the model provider, and a change to what remote access can do.

## Implementation and evidence

Slices 1 to 3 are built; slices 4 to 6 are not. The server serves `devices.link` and takes marks, but the app opens no link and gives no mark, so no message gets a computer. The app's [link.ts](../../../../apps/desktop/src/main/device/link.ts) does not know the server's `confirm` message yet, which slice 4 adds with the marks. The shared connection refuses every `device.*` request (`onRequest` in [connection.ts](../../../../packages/hermes/src/connection.ts)) **[source]**, and `link.ts` refuses everything it is sent. Each slice is done when its proof is observed.

| Slice                                                            | Owned paths                                                                                                                                                                                                                                                                  | Tests and proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. The rule, on or off (built)                                   | `packages/api/src/company/work-place.ts`, `work-place-change.ts`, `enrollment.ts`, `delivery.ts`, `apart.ts`, `provision.ts`, `routers/company.ts`, `routers/computer.ts`, `packages/db` with its migration, `hermes-plugin/work_place.py`, the policy page, `packages/i18n` | `work-place.test.ts`: a Bot cannot change or undo the rule, a stale digest is refused, a paired machine, a new pairing and another place are refused, a second server on the same Hermes ends no rule but its own, and a removed or lost rule is reported and put back by the server with the channel. `test_work_place.py`: each row of "What one computer covers" that says refused. `connection.test.ts`: `device.*` is refused. `work-place.spec.ts` on the development Hermes: a cloud browser key, an SSH machine and an SSH place are each refused                                          |
| 2. The link with its refusal, then the device connection (built) | `apps/desktop/src/main/device/` with only the link and its refusal, before any execution code; then `packages/hermes/src/device-connection.ts`, `connection.ts`, `gateway-module.ts`, `packages/hermes` contract (`scripts/computers.ts`)                                    | `link.test.ts`: a forged `device.exec` with a valid-looking grant is refused under every rule, with no rule received and after 30 s of silence. `device-connection.test.ts`: a request for another conversation, Bot or computer is refused. `pnpm hermes:contract`: two devices on two conversations of one Bot each get only their own request; the shared connection gets none and still answers the person's questions; the neutral description works with every file tool; withdraw, open again and cancel; with `one` or `workspace` a scripted call for `device="user"` reaches no computer |
| 3. Server path (built)                                           | `packages/api/src/devices/`, `schemas/devices.ts`, `access/policies.ts`, `company/message-actions.ts`, `apps/server`, `packages/api/scripts/devices-contract.ts`                                                                                                             | **Adversarial test:** two people, each with two linked computers, one Bot. Every row of the turn table, swapped session, computer, mark and account IDs, a turn change between authorize and exec, a joined message and a reused mark. All four links record what they receive; the three wrong ones must receive nothing. `devices.test.ts` holds it with a made-up Hermes, and each check was taken out once to see a test fail. `contract:devices`, part of `pnpm hermes:contract:multi`, repeats on the development Hermes what a scripted turn can reach                                      |
| 4. Desktop executor and consent                                  | `apps/desktop/src/main/device/`, `preload/`, `shared/channels.ts`, `THIRD_PARTY_NOTICES.md`                                                                                                                                                                                  | Unit tests for grants, environment, kill and consent keys. The page and a frame cannot reach the channel. A run on macOS, Windows and Linux: first question, Off, quit during a command, a detached process                                                                                                                                                                                                                                                                                                                                                                                        |
| 5. Chat step, windows, record                                    | `apps/web` chat and Computer page, `packages/core`, `packages/i18n`, `hermes-plugin/reach.py`                                                                                                                                                                                | `pnpm smoke --config desktop.config.ts`: a message from the app writes a file on the test computer, and the same from a browser is refused. `device="user"` passes when the Bot's own computer is turned off in conversations, since it reaches the person's. Logs hold no command                                                                                                                                                                                                                                                                                                                 |
| 6. Paired homes                                                  | `packages/api/src/company/peer.ts`, `apps/server/src/companion*.ts`                                                                                                                                                                                                          | Slice 3's adversarial test over a paired home; an old companion is refused                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

Slices 2 to 5 ship together and bring the value `workspace` and the words about people's computers. Slice 1 ships alone.

These statements become false or incomplete and change with the slice that makes them so:

- `AGENTS.md` "Minimum verification is the product default": one question per Bot for a person's computer. "No terminal for users": still true, with a Bot's commands on the person's computer named.
- [Product README](../../../../docs/product/README.md): Bots work only in their own environment ("Layers", "Actors"), and work needs no further question. The [glossary](../../../../docs/glossary.md) lacks the new terms, and the feature table in the [root README](../../../../README.md) lacks the feature.
- [ADR-020](020-desktop-shell-with-electron.md) and [desktop](../references/desktop.md) with its architecture: the shell adds only what a browser cannot, listed without running commands. That the app opens no gateway connection stays true.
- [ADR-029](029-access-to-each-bot-per-person.md): "What a private conversation reaches" names three parts and one server.
- [Security](../references/security.md) step 3 and its [threat model](../references/security/threat-model.md): a Bot's tools run as the server's user.
- The [API reference](../references/api.md) lacks the procedures of slices 4 and 5.

The repetition covers two people at once, a message from a browser, a used or swapped mark, a turn of no person, a queued message from a second computer, and a lost right, a sign-out, a second reader and the rule, each in the middle of a command **[observed]**. Joined messages, a turn change between authorize and exec, the sizes and the time limits have only the made-up Hermes.

Not verified: slice 1's smoke spec, so its pages in a browser, any command or file tool run by a real shell on a person's computer, the link over a network, Podman's own answer on where its containers run, a restart clearing the prompt text, and every operating system.

## Verification

Success: a person writes from the desktop app, allows the Bot once, and a file appears on that computer and nowhere else. Failure cases: the adversarial test of slice 3, a request with `one` or `workspace` in force, consent attempted from the page, and a computer unplugged during a command. Slices 2, 3 and 6 need the development Hermes; slice 4 needs a run on each system. Unit tests alone do not close any of them.

`pnpm skills:check` validates this record. The packages' own `check-types` and tests, `pnpm hermes:contract`, `pnpm hermes:plugin` and the named smoke run cover the slices.

## Revisit conditions

- Hermes names the submission or person in `device.*`, allows several devices per connection, or changes sticky routes.
- Hermes streams output or gives background commands an owner that ends with the turn.
- Shared conversations need a computer; that needs consent from every reader.
- Approvals stop being off by default, which could replace the question per Bot.
- A workspace needs a real boundary under `one`; that means an operating-system sandbox or network rules, not another tool check.
