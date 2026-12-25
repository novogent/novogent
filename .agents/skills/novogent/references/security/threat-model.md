# Threat model

Each row names the control that owns a class and the negative case that shows the reached path uses it. Read only the classes that apply to the boundary under review. State marks whether the control exists today; a planned control is a finding until it exists. The control is the owner: a caller that reimplements it is a finding even when its copy looks correct.

## Identity and sessions

| Class | Control | State | Negative case through the real caller |
| --- | --- | --- | --- |
| Unauthenticated access to company data | `protectedProcedure` and `requireAuth` in [packages/api](../../../../../packages/api/src/index.ts) | Exists | A `bots.*` call without a session cookie is refused with `UNAUTHORIZED`. |
| Anyone can become a member | First account is an owner, and on an installed server only with its owner code; later accounts only through a pending invitation ([ADR-023](../../decisions/023-invite-only-accounts-with-a-first-superadmin.md)) | Exists | A first sign-up without the owner code is refused with `OWNER_CODE_INVALID`; a sign-up without an invitation after the first account is refused with `SIGN_UP_CLOSED`; a used, expired or cancelled link is refused. |
| Invitation link guessed, leaked or replayed | 256-bit secret stored only as SHA-256, compared in constant time, used once by a conditional update, valid 48 hours, cancellable, and void once whoever made it may no longer invite ([invitations.ts](../../../../../packages/auth/src/invitations.ts)) | Exists | A real id with a forged secret is refused `INVITATION_INVALID`; a used link `INVITATION_USED`; a cancelled one, and one whose maker was made a member, `INVITATION_REVOKED`. |
| A member without `invite` manages invitations, or one with it gives more than they have | The `permitted` policy ([policies.ts](../../../../../packages/api/src/access/policies.ts)) and the maker's own rights, asked when the link is made and when it is used | Exists | A member's `invitations.create`, `list` or `revoke` is refused with `FORBIDDEN`, and a Bot's `invitations.create` with `NEEDS_OWN_DEVICE`. |
| A member takes the installation over | `superadminProcedure` on `transfer.setOwner` and on `company.undo`; `superadmin` is a field no request sets ([ADR-023](../../decisions/023-invite-only-accounts-with-a-first-superadmin.md)) | Exists | A member's `transfer.setOwner` is refused with `FORBIDDEN`; a sign-up that sends `superadmin` creates a member; the last owner cannot be made a member (`LAST_OWNER`). |
| Stolen or lost device | Device list, closing one device, the app lock on the phone (plan 6.4) | The device list and closing exist; the phone's app lock is planned | A closed device's next request is refused and its local chat list is cleared. |
| Password guessing | Passkeys first, password only as fallback, rate limits on sign-in (plan 6.4) | Exists, with limits in production only (`signInLimits`); no record of a refused sign-in was found | Repeated failed sign-ins are slowed or refused and recorded. |
| Cross-site requests with the session | The origin check in [request-gate.ts](../../../../../apps/server/src/request-gate.ts) for the API and the live sockets, better-auth's own for `/api/auth`, CORS limited to the trusted origins | Exists | A POST with the session cookie and another site's `Origin`, or `null`, is refused with 403 and runs nothing. |
| A Novogent page framed by another site | `X-Frame-Options: DENY` and `frame-ancestors 'none'` on every answer except an app's frame, which has its own policy | Exists | `/api/health` and the web app's document carry both headers. |
| An old session made recent through a desktop code | `requireRecentSignIn` on `/device/approve` | Exists | A day-old session's approval is refused `SESSION_NOT_FRESH` and the code stays pending. |
| One caller exhausts the server | Body limits by caller and procedure, sockets that end alone, bounded sign-in counters | Partly: open sockets and streams per account are not bounded | A 70 KB body without a session is answered 413; a malformed upgrade is refused and the next one is served. |

## Remote access

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| Exposed inbound port | Cloudflare Tunnel opened outward by the server; Tailscale as a private option ([ADR-013](../../decisions/013-remote-access-through-the-apps.md)) | Exists | From outside, only the tunnel address answers; the server port does not. |
| Reachable without a session | Only sign-in, sign-up (ADR-023), `access.status`, `invitations.check`, pairing, routine webhooks and shared template links are unauthenticated, with rate limits and audit records | Planned | Every other path through the tunnel refuses without a session. |
| A shell for a person | No terminal, SSH or shell feature in any app; server work is asked of a Bot in chat. The one program a person puts on the server is a routine's check, which only an owner sets and which runs only while the files in its folder are the ones it was set with ([routine-check.ts](../../../../../packages/hermes/src/routine-check.ts)) | Holds, with two limits: a file the script names in another folder is not held, and a swap between the comparison and the start is not caught | A member's `routines.setCheck` is refused `FORBIDDEN`; a check whose folder changed does not run. |
| A routine started from outside | The webhook exists only once the superadmin sets it up; Hermes starts the routine only for a call signed with its secret (32 random bytes or the sender's own), refuses an off webhook, allows 30 calls a minute per route and drops repeats; the server starts at most `perHour` runs an hour (30 at first), forwards with a 1 MB limit and no cookie, and keeps of a call only its time, event name and outcome (`routine_call`, the newest 50) ([ADR-013](../../decisions/013-remote-access-through-the-apps.md)). The body reaches the Bot fenced as data, and while the webhook is on the routine's runs, and what they start, have its person's rights by name without `manage` and open no memory. Who saved the secret is recorded, and `transfer.webhooksLeft` lists the webhooks whose secret somebody who is no owner saved, until each gets a new one | Exists | An unsigned call answers 404, a signed call to an off webhook 403, and a member's `routines.saveHook` is refused `FORBIDDEN`. |
| A shared template read by anyone | A link carries only the parts a person picked, copied when shared; the owner first sees every key, address, phone number, folder and known name in them and replaces or keeps each, the server searches the copy again and makes no link while one is undecided, and a real key never leaves; the token is 32 random bytes kept as its SHA-256; the route answers only an open share and 404 for an unknown or stopped one; the share list on the Bot names who shared what, and anyone in the company stops it | Exists | An unknown token and a stopped share both answer 404, and `templates.read` of a stopped link is refused `TEMPLATE_GONE`. |
| A template that brings in more than shown | `templates.install` reads the link again, refuses it when its files are not the ones read (a SHA-256 `digest`), and installs only parts the person kept by name; routines keep only what to do and when (no model, delivery, script or working folder) and arrive paused; a git distribution is cloned over https only, without the machine's git setup, hooks or symlinks | Exists | A kept part the template does not hold is refused `UNKNOWN_PART`; a link that answers with other files is refused `TEMPLATE_CHANGED` and makes no Bot; the installed routine is paused. |
| A copied or imported Bot that brings in more than shown | `botAdmin.reviewCopy` and `botAdmin.reviewFile` show its instructions, skills and files; provisioning refuses a file, or a copy from another machine, without the digest of exactly what was read, and a Bot cannot send that digest | Exists | An import without `reviewed`, or with the digest of other contents, is refused `CONFLICT`. |
| A temporary tunnel used permanently | The quick tunnel only for a first trial (plan 6.4) | Exists: `novogent tunnel --quick` warns and ends with Ctrl+C | The installer replaces it with a named tunnel or warns that the address changes. |

## Hermes connection

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| Ticket disclosure | Grant parsed with the ticket only in `protocols`; nothing logs the attach stdout ([connection.ts](../../../../../packages/hermes/src/connection.ts)) | Exists | A full turn's server log contains no ticket or `hermes-gateway-ticket.` string. |
| Argument injection into `hermes -p` | Company ID validation, binding lookup and `assertProfileName` before `execFile` without a shell | Exists | Local profile names `-p`, `../x` and `Ada` are refused before any child process starts. |
| Client reaching Hermes | `hermes-server-only` validator; gateway on loopback | Exists | A client import of `@novogent/hermes` fails `pnpm validate`. |
| Server secrets in Hermes processes | An allowlisted environment for `hermes` children (`hermesProcessEnv`) | Exists | A gateway started by the server has no `BETTER_AUTH_SECRET` or `DATABASE_URL` in its environment. |
| Development against a real company | `HERMES_HOME` set to `.dev/hermes` on every command ([ADR-009](../../decisions/009-development-against-the-development-hermes.md)) | Rule only; no guard in the scripts | The contract script refuses to run without the development home. |

## Bot authority on the host

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| A Bot reads Novogent's secrets or database | Hermes's Docker terminal backend for Bots; secrets outside the Bot's reach | The owner's choice on a Bot's Computer page; off by default | A Bot's terminal command cannot read `apps/server/.env`. |
| A Bot spends or commits beyond policy | Closed list, budget stop, audit log ([ADR-004](../../decisions/004-minimum-verification-with-audit-and-undo.md)) | Exists | Spending above the limit stops the Bot and reaches a person. |
| A command meant for one person's computer reaches another's | `DeviceDesk` ([desk.ts](../../../../../packages/api/src/devices/desk.ts)): one link per sign-in and computer, a mark that link confirms and that counts once, and the rule, sign-in, right, holder and readers read again for every request ([ADR-031](../../decisions/031-a-bot-on-the-persons-computer.md)) | Exists | With two people and two computers each, a request in one's turn reaches the computer that turn was sent from and none of the other three; a browser, routine, shared topic or used mark reaches none. |
| A server, a page or a frame runs a command on the person's computer | The main process alone decides ([workspace.ts](../../../../../apps/desktop/src/main/device/workspace.ts)): an https address, a `people` rule younger than 30 s on that link, the person's yes for the address, account, Bot and computer, and a grant made there for one turn, conversation and mark. A page can only ask for a mark, and gets one for a press the main process saw itself ([ADR-031](../../decisions/031-a-bot-on-the-persons-computer.md)) | Exists; run on macOS only | Without any one of these the command is refused, and it ends with its process group when one of them ends. |
| A prompt injected through a web page or file | Bot output treated as data; Novogent never runs commands or changes settings because a Bot's text says so | Holds for current code | A reply containing instructions to Novogent changes nothing outside the chat. |

## Untrusted content on screens

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| Markup in Bot output | Text through Novogent's Markdown tree; maths as KaTeX MathML with `trust: false`; diagrams drawn in a frame closed to the network and shown as an SVG picture ([ADR-025](../../decisions/025-rich-bot-output-in-isolated-renderers.md)) | Exists | A reply containing `<img src=x onerror=…>` renders as visible text. |
| A Bot's live page | Opaque-origin `srcdoc` frame (no `allow-same-origin`); file read under handed-over rules, with pictures only from the page's own folder or below; prompts only from that frame with its token, right after the person's press, 500 characters, one a second; a registered view, which only an owner saves, loads nothing from the web; its measurements in a closed schema (`pages.drawn`) ([ADR-025](../../decisions/025-rich-bot-output-in-isolated-renderers.md)) | Exists | A preview's script cannot read the app's cookie or storage, and a message from another window sends nothing. |
| A page claims a part the person did not point at | The report of a frame is read against a closed schema (role from a list, a selector on one line, 200 characters), heard only while the person points, shown to them, and becomes a comment only by their press outside the frame; the message calls it material ([point.ts](../../../../../packages/core/src/chat/point.ts)) | Exists | A page whose script sends choices all the time leaves no comment (`company-apps.spec.ts`). |
| A company app's page | Opaque-origin frame whose content policy names its version's own address; only listed reads, with the rights its viewer and its publisher share, as far as the call that published it reached; prompts and navigation only after a press ([ADR-028](../../decisions/028-company-apps-in-isolated-frames.md)) | Exists | A page's call to a write, or to a Bot its publisher may not see, returns nothing of it; a page never opens `/device`. |
| Links in Bot output | Planned link rendering that shows the destination and opens outside the app | Planned | A link labelled with one address cannot open another without showing it. |

## Secrets and logs

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| Committed secrets | varlock `.env.schema` with empty sensitive values; `.env` gitignored | Exists | `git ls-files` lists no `.env` file. |
| Secrets in logs | Hono logger with the path only and its keys starred; a refused input logged by field names | Exists | A refused input's log line names the field and not its value. |
| Agents typing credentials | AGENTS.md "Keep credentials and personal data out" | Rule | Test accounts are generated at runtime and never printed. |

## Notifications and devices

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| Content seen by Expo, Apple or Google | Payload encrypted and signed with the device's pairing key ([ADR-018](../../decisions/018-push-through-expo-with-encrypted-payloads.md)) | Planned | The payload Expo receives contains no readable text. |
| A push address used by another server | The address stays on the server it paired with; unregistered addresses are deleted after receipts | Planned | A removed device no longer receives notifications. |
| Shared send limit exhausted | Per-installation rate limit and retry (plan 6.5, S19) | Planned | A burst from one installation is spread out instead of failing. |
| Content seen by a browser's push service | Each Web Push note is encrypted for the one browser (RFC 8291) and signed with the installation's VAPID key; "Hide what they say" leaves only the sender | Built | `push/web-push.test.ts` matches RFC 8291's worked example and the notifier test reads a push back only with the browser's key |
| Text a Bot read makes it call the person | Calls are off until the person switches them on. A call on the Bot's own judgment also needs the Bot chosen by the person on their own device, and rings twice a day at most. Work an outside event started cannot claim that the person asked, and a person who had not asked denies the claim with one press, after which that Bot rings no more on it | Built, with a limit: the server cannot check a claim that the person asked, so where asked-for calls are on, a misled Bot can ring them until they deny it | `push/calls.test.ts` refuses the claim, a Bot not chosen and the third ring |
| The server posting to an internal address | A push address must be https to a named host: no IP literal, no bare, `.local` or `.internal` name, no credentials; loopback only in development | Built | `pushAddressAllowed` refuses them in `push/notifier.test.ts`; a host name that resolves to a private address is not checked |

## Supply chain

| Class | Control | State | Negative case |
| --- | --- | --- | --- |
| A release action whose tag moves to other code | Every action in the release workflow named by its commit; the publish job runs no package's install script | Exists | `desktop-release.yml` holds no `uses:` with a tag. |
| A Hermes catalog plugin with hidden access | Read its code and what it accesses, check license and maintenance, pin the version (plan section 2) | Rule | A plugin is not installed without a pinned version and a recorded reason. |
| An installed server that gets other npm packages than the ones built and checked | `npm-shrinkwrap.json`, made from `pnpm-lock.yaml`, pins the version and content hash of every package the server loads; the installer runs `npm ci --ignore-scripts` inside the package ([app.ts](../../../../../packages/installer/src/steps/app.ts)) | Exists | A package whose content differs from its hash fails the installation. |
| A forged, altered or old Novogent release offered to an installed server | A signature by a built-in key over the manifest's exact bytes, then the package's size and hash, then the build inside it; never older than what runs or was seen ([release/](../../../../../packages/installer/src/release/index.ts)) | Exists | `release.test.ts`, `install.test.ts` and `desk.test.ts` refuse a wrong key, an altered package, a foreign redirect, a path outside the archive and an older build. |
| A vulnerable npm dependency | Versions from the catalog (`pnpm deps:check`), advisories against the baseline (`pnpm deps:audit`), which the desktop release workflow runs before it builds | Exists | A new high advisory fails `pnpm deps:audit`. |
