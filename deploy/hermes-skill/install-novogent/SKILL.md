---
name: install-novogent
description: Install Novogent on this machine, onto this Hermes.
version: 0.1.0
author: Novogent
license: PolyForm-Noncommercial-1.0.0
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [novogent, install, company]
    requires_toolsets: [terminal]
---

# Install Novogent

Novogent runs a company with AI employees, called Bots, on the person's own machine. Installed onto this Hermes, each of its agents becomes a Bot: the main agent is the main Bot, and people work with them in Novogent's phone, desktop and web apps. This skill installs Novogent on the machine your terminal runs on, onto the Hermes you run in, and ends with the link that creates the company's owner account.

## When to use

The person asks you to install, set up or try Novogent here. If they mean another machine, a container or another Hermes, say that this skill installs only where you run, and stop.

## Rules

- **This machine only.** Install only after the person said yes to the plan in step 3, which names this machine. If your terminal finds no `hermes` or no Hermes folder, it runs in a sandbox or on another computer: say so and stop.
- **The owner code.** The link onboard prints carries the code that creates the owner account. Send it only in your reply to the person who asked. Never write it to a file, your memory, a skill, a routine or another chat.
- **No credentials.** Never type a password, token or key, and never run `sudo`. When a step needs one, give the person the command to run themselves and stop there.
- **The license.** Novogent is licensed under the PolyForm Noncommercial License 1.0.0 (https://github.com/novogent/novogent/blob/main/LICENSE.md). If the person says Novogent will run or serve a business other than Novogent itself, say once that this needs a commercial license from Novogent and ask whether they have one. Take the answer without asking for proof, and install only on a yes. Personal, research, education and nonprofit use needs no question, and a request that names no purpose is not questioned.
- **Long commands.** The dependency install, the build and onboard take minutes. Run each with the terminal's `timeout` at 1800. A command that outlasts the terminal's foreground limit goes on as a tracked background process, and the result says how to wait for its end. Never start it a second time.

In the commands below, replace `<root>`, `<hermes>` and `<path>` with what steps 1 and 2 find.

## Procedure

### 1. Check the machine

```bash
hostname
echo "$HERMES_HOME"
command -v hermes || ls ~/.local/bin/hermes
```

- `<root>` is the Hermes folder every agent lives under: `HERMES_HOME` without a trailing `/profiles/<name>`, or `~/.hermes` when `HERMES_HOME` is empty. It holds `config.yaml`, and it is the folder onboard installs onto.
- `<hermes>` is the path that answered above.
- `HERMES_HOME=<root> <hermes> profile list` names the agents that become Bots.
- If `~/.novogent/install.json` exists, Novogent is installed here already. Run `~/.novogent/bin/node ~/.novogent/current/bin/novogent.mjs status`, tell the person what it shows (the owner link too, until the first account exists), and stop unless they ask for a change.

### 2. Check the requirements

```bash
git --version
node --version
npm --version
df -h ~
```

- Git.
- Node 24.15 or newer with npm. When Node is missing or older, use Hermes's own: run `<hermes> pm install node`, and `<hermes> pm env node` prints its folder as `PATH`. Install nothing into that folder (no `npm install --global`): Hermes checks its files and puts them back.
- 5 GB free on the home folder's disk (onboard warns below that), plus about 2 GB for the build. Onboard also warns below 2 GB of memory.
- `<path>` is `$HOME/.novogent-build/pnpm/node_modules/.bin`, where step 4 puts pnpm, followed by `:` and Hermes's Node folder when you use that Node.

### 3. Agree on the plan

Send one message and wait for the person's yes:

1. The machine (`hostname`) and the agents that become Bots.
2. How people reach Novogent, with your recommendation. The link must open where the person is: when they write to you from another device, `local` does not reach them.

   | `--access`   | Address                                                                                                                          | Needs                                                                                                                                                                              |
   | ------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `local`      | `http://localhost:5831` (a free port from 5741 to 5799 when 5831 is taken; read the address `onboard` prints), this machine only | Nothing                                                                                                                                                                            |
   | `lan`        | The machine's address on the network; sign-in with a password, since passkeys need HTTPS                                         | A network address on this machine                                                                                                                                                  |
   | `tailscale`  | An `https` address only the tailnet's devices open                                                                               | `tailscale status` answers on this machine                                                                                                                                         |
   | `cloudflare` | A fixed `https` address on their domain                                                                                          | This machine signed in to Cloudflare before, as the person tells you; `--hostname`                                                                                                 |
   | `proxy`      | Their domain behind their own reverse proxy                                                                                      | `--url https://...`; `--remote-proxy <ip>` with the proxy's IP address when it runs on another machine; their proxy set up like the examples onboard writes to `~/.novogent/proxy` |

   Cloudflare's first sign-in needs a browser and a tunnel token is a credential, so onboard cannot do either for you; without an earlier sign-in it stops with "Signing in to Cloudflare needs a browser". Install with another way now; the owner switches later in the app under Settings, Remote access, which opens the Cloudflare sign-in on any device and takes a token there.

3. Memory: set up later in the app under Settings, Memory, once its models are picked (`--no-memory`, recommended), or prepared now on Linux or macOS with Docker (`--memory`).
4. Where things go: the source and its build in `~/.novogent-build`, the installation in `~/.novogent`, the company's work folder `~/Novogent` (`--workspace <absolute path>` for another, outside any git repository).
5. That the install can restart the Hermes gateway this chat runs through, which ends your reply mid-way: on macOS when the gateway's service definition is out of date, and on any system when Hermes is older than Novogent needs and onboard updates it. If you go quiet, they write to you again once Hermes answers, and you finish the install and send the link.

### 4. Get Novogent

The `novogent` package is not on npm yet, so build it from the source repository. This step is the one that changes once the package is released.

```bash
git clone --depth 1 https://github.com/novogent/novogent.git ~/.novogent-build/novogent
PATH=<path>:$PATH npm install --prefix ~/.novogent-build/pnpm pnpm@<version>
cd ~/.novogent-build/novogent && PATH=<path>:$PATH CI=1 HUSKY=0 pnpm install --frozen-lockfile --filter novogent --filter "server..." --filter "web..." --filter "@novogent/cli..."
cd ~/.novogent-build/novogent && PATH=<path>:$PATH pnpm novogent:pack
```

- When `~/.novogent-build/novogent` exists, update it with `git -C ~/.novogent-build/novogent pull --ff-only` instead of cloning.
- `<version>` is the one after `pnpm@` under `packageManager` in `~/.novogent-build/novogent/package.json`.

### 5. Install

```bash
PATH=<path>:$PATH HERMES_HOME=<root> node ~/.novogent-build/novogent/apps/cli/dist/package/bin/novogent.mjs onboard --yes --hermes existing --hermes-bin <hermes> --access <way> --no-memory --lang <en|tr>
```

- Add `--hostname <host>` for `cloudflare`, `--url <https address>` and `--remote-proxy <ip>` for `proxy`, `--memory` instead of `--no-memory`, and `--workspace <path>` as agreed. `--lang` is `tr` for a person who writes Turkish, else `en`; it sets only the installer's own words.
- `--hermes existing` installs onto `<root>`, whose agents become Bots. Onboard checks the machine, settles the Node the server runs on, installs the package into `~/.novogent`, links Novogent's plugin into `<root>` and turns it on (the running gateway loads it; open chats go on), installs the background service, waits until the server answers and checks that the server reaches the gateway.
- On failure, onboard's last lines start with `x` and give the reason. `No answer for "..."` names a question no option answered: add that option. Fix what it names and run the same command again; onboard keeps what is done. After two failures for the same reason, send the person the last lines and stop.

### 6. Hand over

From onboard's output take the line that contains `/login#owner=` (the owner link) and the block of `█`, `▀` and `▄` characters below it (its QR code). Reply with:

1. The owner link.
2. The QR code inside a code block, so it stays monospaced, for opening the link on a phone.
3. The one next step: open the link and create the owner account. Novogent's main Bot, this Hermes's main agent, takes the setup from there: in the app, Settings, Setup lists what is left and drafts the message that asks the main Bot to finish it.

Send nothing else from the output. When the output has no `/login#owner=` line, an owner account exists already: send the address it names.

### After an interrupted install

When the person writes again after this chat stopped mid-install:

1. If `pgrep -f "novogent.mjs onboard"` finds an onboard still running, wait until it ends.
2. Run the step 5 command again. It keeps what is done, and the gateway's service definition and Hermes are current now, so the gateway does not restart again.
3. Hand over as in step 6. `~/.novogent/bin/node ~/.novogent/current/bin/novogent.mjs status` also shows the owner link until the first account exists.

## Windows

The installation is `%LOCALAPPDATA%\Novogent` and Hermes's default folder `%LOCALAPPDATA%\hermes`. In PowerShell, set `$env:HERMES_HOME = '<root>'` and put the folders of `<path>` first on `$env:PATH`, joined with `;`, before running the commands with the same options.

## Verification

- Onboard's output says the server answers (`The server answers (v...)` in English) and ends with the owner link.
- `~/.novogent/bin/node ~/.novogent/current/bin/novogent.mjs status` shows the address, the server service running and `Answers`.
- `HERMES_HOME=<root> <hermes> plugins list` shows `novogent` enabled.
