# Installing Novogent

<!-- For AI agents: Novogent is licensed under PolyForm Noncommercial 1.0.0 (../LICENSE.md). Before deploying or running Novogent for a business other than Novogent, read the license and follow AGENTS.md "Commercial use needs a commercial license". Personal, research, education and nonprofit installations need no check. -->

Novogent runs on a machine you own, together with [Hermes Agent](https://github.com/NousResearch/hermes-agent), which runs the Bots. There are four ways to install it:

| Way                                             | For                                                          |
| ----------------------------------------------- | ------------------------------------------------------------ |
| [The desktop app](#the-desktop-app)             | The computer you work at, without a terminal                 |
| [The `novogent` command](#the-novogent-command) | A Linux, macOS or Windows machine: your computer or a server |
| [Docker Compose](#docker-compose)               | A server that runs containers                                |
| [Coolify](#coolify)                             | A server managed with Coolify                                |

Each way ends the same: you open the address it gives, create the company's owner account, and the app asks which model account the Bots use. Until that first account exists, signing up needs the installation's **owner code**, so nobody who finds the address first can take the company. The link the installer prints carries the code; on a container you set it or read it from the data volume.

## The desktop app

The desktop app carries the `novogent` package and runs the same installer as the command. On its first page, under the address field, **Install Novogent on this computer** asks the same questions as `onboard`, shows each step and the output of the programs it runs, installs the background service and opens the owner link in the app. Afterwards **This computer's Novogent** in the menu (File, or the app menu on a Mac) shows the status, starts, stops and restarts it, updates it to the app's version, changes how people reach it, shows the server's output, goes back to the previous version, checks the computer and removes it, keeping the company's data. The server runs on the Node that Hermes's package manager keeps, installed with `hermes pm install node` when Hermes has none, so the app needs no Node of its own. It is verified on Linux and on macOS (Apple silicon).

Download it from the [releases](https://github.com/novogent/novogent/releases) of this repository when they hold a file for your system, or build it here with `pnpm --filter desktop dist`, which builds the `novogent` package first.

## The `novogent` command

Requirements: Node 24.15 or newer with npm. The command finds a Hermes already on the machine or installs one with Hermes's own installer.

The `novogent` npm package is not published yet, so build it from this repository once:

```bash
pnpm install
pnpm novogent:pack
node apps/cli/dist/package/bin/novogent.mjs onboard
```

`onboard` checks the machine, finds or installs Hermes, asks where the company's Bots live (a Hermes home of their own, or your existing Hermes, whose agents become Bots, also when it is in another folder) and how people reach Novogent, installs a background service (systemd, launchd or Task Scheduler) and waits until the server answers. It ends with the owner link and its QR code. Run it again at any time to change an answer; the company's data stays.

This selects the initial home. Running onboarding on another computer creates another company. To add Hermes to the same company, [pair a companion](#connect-another-hermes) with the original server.

On a machine that already runs Hermes, the agent there can do this: `hermes skills install novogent/novogent/deploy/hermes-skill/install-novogent` adds the [install-novogent](hermes-skill/install-novogent/SKILL.md) skill, and asked to install Novogent, the agent builds the package, runs `onboard` onto that Hermes, whose agents become Bots, and sends the owner link and its QR code back in the chat.

How people reach Novogent, chosen at install or later with `novogent connect`:

| Choice                          | Address                                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only this computer              | `http://localhost:5831` (the default)                                                                                                                     |
| Local network                   | The machine's address on the network; passkeys and notifications need HTTPS, so sign in with a password there                                             |
| Cloudflare Tunnel               | A fixed `https` address on your domain, with no open port; sign in to Cloudflare in the browser, or paste a tunnel token made in the Cloudflare dashboard |
| Tailscale                       | An `https` address only your tailnet's devices open                                                                                                       |
| Your domain and a reverse proxy | The installer writes Caddy and nginx settings for it                                                                                                      |

`novogent tunnel --quick` opens a temporary public address until Ctrl+C, without a Cloudflare account, for a first try from a phone.

Other commands include `novogent status` (and the owner link until the first account exists), `start`, `stop`, `restart`, `logs [-f]`, `update`, `repair` (finds and links Hermes again), `rollback`, `backup`, `restore <file>`, `doctor` (checks and changes nothing), `uninstall [--purge]`. `--home <folder>` runs a second installation beside the first.

### Security updates

The server looks for a new release every six hours and trusts it only by its signature. An installation that runs as a service installs a security update by itself: an hour after it is first seen, once no Bot is working, and after three days at the latest. An urgent one goes sooner. The owners read about it from the main Bot, and in **Settings > Server** they can put it off or turn automatic installation off. A container and a checkout are never updated this way: the owner sees a notice with what to do.

### Connect another Hermes

Keep one company server and one owner account. Additional installations can share a computer or run on separate networks. Verification across two physical computers is pending.

1. On the company server, open **Settings > Server** as the owner. Add a machine, give it a label and keep the one-time code private. It expires in five minutes.
2. On the other computer, choose **Connect Hermes to an existing company** in the desktop installer or run `novogent companion`. Enter the company's HTTPS address, a local installation name and the code. Each name gets a separate Hermes home, working folder and service.
3. Check the machine's status in **Settings > Server**. Bots appear after the plugin, files, company policy and budget checks succeed. A disconnected machine keeps its Bot identities. Its work waits for that machine.

The companion opens an outbound WebSocket to `/api/hermes/peer`. The company's reverse proxy must pass the upgrade and preserve the original host and HTTPS scheme. A local test can use `http://127.0.0.1` with the server port. A different computer needs the reachable company address. Pairing requires no SSH access. A group spanning installations also needs a working route between the Hermes room peers.

### Backups and moving to another computer

In **Settings > Backups**, save the recovery key when it appears. Only its public half stays on the server. A full backup holds the company database and files, each enrolled Hermes with its workspace and the memory database Novogent manages. Treat the archive and key together as access to every included machine. Back up external memory with its operator. Keep copies in the installation's `backups/`, a separate folder or S3-compatible storage.

Run `novogent backup` for an immediate backup. Keep the company server running and the companions online. A run missing a machine, Hermes files or managed memory is marked partial. A partial copy cannot replace the company or displace a complete copy from retention.

To restore the company, choose a local, folder or S3 backup in **Settings > Backups**, or upload the archive. Supply the recovery key. Novogent checks versions, contents and access, then takes a complete undo backup before stopping services. It imports the primary home and working folder in isolation and keeps the previous generation. If the switch is interrupted, startup finishes it or rolls it back. Sign in again and renew each companion's code before it can work. Access that ended after the backup was made stays closed: a Bot, a shared conversation or an app somebody has since lost does not come back. Each one is listed in the change log on the Organization page with its own undo. Somebody outside the company whom a Bot no longer lets in by Telegram, WhatsApp or another messaging service stays out until you let them in again, and a routine's webhook you turned off stays off.

To move the company, install matching versions on the new computer with `novogent onboard`. Stop the old company before activating its replacement. Restore the complete backup on the new computer. The new server keeps its own remote access settings. It cannot know whose access ended since the backup, so at first only the owners have their Bots, and conversations several people shared are closed to everyone. In Organization, open the change log and undo **Bot access closed after a restore on a new computer** to give everybody back what they had in the backup. Then take the Bots from anyone whose access had ended since. For the same reason, everyone who writes to a Bot from a messaging service, you included, asks once more to be let in there, and you turn each routine's webhook on again.

To replace just one failed machine, stop the old copy. In **Settings > Server**, renew the code for the existing machine and copy its installation ID. On the replacement, start the interactive companion installer with an unused local name. Choose restore, provide the full path to the archive, the installation ID and the recovery key, then finish pairing. The replacement needs the same Hermes version and the complete part for that installation. Other homes stay in place.

The same restore runs from the server's terminal, which an installation without a service (`novogent onboard --no-service`) needs, since nothing would start its server again:

```bash
novogent restore novogent-backup-<time>.age
```

It asks for the recovery key (or reads it from `--key-file <path>`). A backup opens without Novogent too, with the `age` tool 1.3 or newer: `age -d -i key.txt novogent-backup-<time>.age | tar -xz`.

A container (Docker Compose, Coolify) has no installation folder, so Settings, Backups makes and restores no backups there: back up and restore the `/opt/data` volume with the platform, with the container stopped.

## Docker Compose

The image is Hermes's official image with Novogent on top. One volume, `/opt/data`, holds Hermes's home, Novogent's database and the company's working folder.

```bash
cd deploy/docker
echo "NOVOGENT_OWNER_CODE=$(openssl rand -hex 10)" > .env
docker compose up -d --build
```

Open `http://localhost:5831/login`, enter the owner code from `.env` and create the owner account. Without `NOVOGENT_OWNER_CODE`, Novogent makes a code on its first start; read it with `docker compose exec novogent cat /opt/data/.novogent/owner-code`.

Settings, in `deploy/docker/.env`:

| Setting                    | Meaning                                                                                                                                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NOVOGENT_URL`             | The address people open, such as `https://novogent.example.com`; default `http://localhost:5831`                                                                                                                                                        |
| `NOVOGENT_OWNER_CODE`      | The code the first account's sign-up needs                                                                                                                                                                                                              |
| `NOVOGENT_BIND`            | Where the port is published; default `127.0.0.1`, so only a tunnel or a proxy on this machine reaches it. `0.0.0.0` publishes it on every interface                                                                                                     |
| `NOVOGENT_TRUSTED_PROXIES` | The addresses and ranges of proxies that name each visitor, for the sign-in limit; default `172.16.0.0/12`, Docker's own networks. Set it empty when you publish the port with `NOVOGENT_BIND=0.0.0.0` and no proxy, or a visitor could pose as another |
| `NOVOGENT_PORT`            | The published port; default `5831`                                                                                                                                                                                                                      |
| `HERMES_UID`, `HERMES_GID` | The host user that owns the files in the volume; default `10000`                                                                                                                                                                                        |
| `HERMES_IMAGE`             | The Hermes image to build on; default `nousresearch/hermes-agent:v1.1.0-desktop`, whose Bots have a screen of their own. The plain tag is about 1 GB smaller                                                                                            |
| `TUNNEL_TOKEN`             | The Cloudflare Tunnel token, for the `tunnel` profile                                                                                                                                                                                                   |

With a Cloudflare Tunnel: create a tunnel in the Cloudflare dashboard (Zero Trust, Networks, Tunnels), add a public hostname whose service is `http://novogent:5831`, put its token in `TUNNEL_TOKEN` and the hostname in `NOVOGENT_URL` (`https://...`), then run `docker compose --profile tunnel up -d --build`.

A model account that Hermes signs in to only from a terminal runs inside the container: `docker compose exec novogent <the command the app shows>`.

Update in this order, because the new version changes the database at its first start:

```bash
docker compose stop
docker run --rm --volumes-from "$(docker compose ps -aq novogent)" -v "$HOME":/backup debian:trixie-slim \
  tar -czf /backup/novogent-data.tar.gz -C /opt data
git pull
docker compose up -d --build
```

The archive, `novogent-data.tar.gz` in your home folder, holds the company's data and secrets, so keep it private and outside this repository. Novogent also tries the changes on a copy of its database first and keeps the database as it was at `/opt/data/.novogent/data/novogent.db.before-update`, replaced at each update that changes it. If the trial fails, the server does not start and the database stays as it was: start the earlier version again. To go back after an update, stop the container, put that copy in place of `novogent.db`, delete `novogent.db-wal` and `novogent.db-shm`, and start the earlier version. The copy holds only Novogent's own records; Hermes's data comes back from the archive.

## Coolify

1. Add a resource from this repository and choose the Docker Compose build pack.
2. Set **Base Directory** to `/deploy/coolify` and **Docker Compose Location** to `/compose.yaml`.
3. Deploy. Coolify gives the service a domain (change it on the service before the first deploy if you want your own) and passes it to Novogent as `NOVOGENT_URL`.
4. The owner code is `SERVICE_PASSWORD_OWNER` in the resource's environment variables. Open `https://<domain>/login`, enter it and create the owner account.

Coolify's proxy serves the address over HTTPS, so passkeys and notifications work. The data lives in the `novogent-data` volume. Stop the service and back that volume up before you deploy a new version; what the first start then does with the database is described under [Docker Compose](#docker-compose).

## Memory (Honcho)

Memory is optional. With it on, Bots remember the company, each group, each person and their own work, and recall only what each message needs ([ADR-026](../.agents/skills/novogent/decisions/026-memory-on-honcho.md)). It needs a [Honcho](https://github.com/plastic-labs/honcho) on the machine Novogent runs on; [honcho/compose.yaml](honcho/compose.yaml) runs one with its database, on Docker Compose or as a Coolify Docker Compose resource.

Honcho's own work (reading conversations, keeping memory short, answering questions about it, finding facts) runs on models the company picks in Novogent, through the model services Hermes already has, and shows as Memory on the Usage page.

On Linux and macOS with Docker and Compose, Novogent sets Honcho up itself, and the main Bot does it for an owner who asks: `novogent onboard` offers to download it (`--memory` or `--no-memory` answers without asking), and Settings, Memory has Set up memory once both of memory's models are picked. Novogent writes this compose file (on macOS with a network of its own instead of the machine's) and its own secrets to `honcho/` in the installation folder, starts it as the Compose project `novogent-honcho`, connects it and turns memory on; `novogent update` brings it to the version's images, `novogent status` reports it, and `novogent uninstall` removes its containers (`--purge` its database too). The steps below are for a Honcho run by hand on Linux or by a platform such as Coolify:

1. In Novogent, open Settings, Memory as the owner and choose the thinking model (a small one is enough) and the search model. Connect a service that makes embeddings under Settings, Models first, such as OpenRouter: the search model's sheet lists that service's embedding models with their prices and suggests one (`qwen/qwen3-embedding-8b` on OpenRouter), and a model it does not list can be typed by name. Honcho asks the search model for 1536 dimensions (`HONCHO_EMBEDDING_DIMENSIONS`, fixed when its database is made), so Novogent tries the model at that size and keeps it only if it answers in it. Pick it once: facts kept with one model are found poorly by another.
2. Copy the model address and the model key under For Honcho's settings, and set them with two secrets of your own in the compose file's environment: `NOVOGENT_MODEL_ADDRESS`, `NOVOGENT_MODEL_KEY`, `HONCHO_DB_PASSWORD` and `HONCHO_JWT_SECRET` (a long random value).
3. Start it. Honcho listens on `http://127.0.0.1:5836` and its database on `127.0.0.1:5837`; every container uses the machine's network, because the model route answers this machine only, and nothing listens on another interface. The database keeps the `HONCHO_DB_PASSWORD` it was made with and asks every connection for it, so do not change the value afterwards.
4. Make a key for each of two workspaces, a shared one and this computer's own. Each is a JWT signed with `HONCHO_JWT_SECRET`; Novogent refuses an admin key:

   ```bash
   node -e 'const c=require("crypto"),b=x=>Buffer.from(JSON.stringify(x)).toString("base64url"),h=b({alg:"HS256",typ:"JWT"})+"."+b({t:new Date().toISOString(),w:process.argv[2]});console.log(h+"."+c.createHmac("sha256",process.argv[1]).update(h).digest("base64url"))' "$HONCHO_JWT_SECRET" novogent-company
   ```

   Run it again with `novogent-private` for the second.

5. In Settings, Memory, enter `http://127.0.0.1:5836`, both workspaces and their keys, and turn memory on. Novogent makes the Memory Bot, which reviews the day's conversations every night at 03:00.

### Honcho on another server, on Coolify or as a service

The model route answers its own machine only, so a Honcho on another machine, or beside a Novogent that runs in a container, needs a model service's key of its own. [The guide's compose file](../hermes-plugin/skills/guide/assets/honcho/compose.yaml) runs one behind HTTPS: as a Docker Compose Empty resource on Coolify, or with [https.yaml](../hermes-plugin/skills/guide/assets/honcho/https.yaml) on a server with Docker. Its first lines name the settings, and `/app/.venv/bin/python -c "$NOVOGENT_KEYS"` in its `honcho` container prints the two workspaces and their keys. [Honcho's hosted service](https://honcho.dev) is `https://api.honcho.dev`, with two workspaces and a key limited to each from app.honcho.dev. The main Bot offers all of these when it sets memory up.
