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

In **Settings > Backups**, save the recovery key when it appears. Only its public half stays on the server. A full backup holds the company database and files, each enrolled Hermes with its workspace and the memory database Novogent manages. Treat the archive and key together as access to every included machine. Back up external memory with its operator. Keep copies in the installation's `backups/`, a separate folder or S3-compatible storage. A backup leaves out the sites Bots are signed in to in their browser and what their tools can download again; after a restore, sign them in again.

Run `novogent backup` for an immediate backup. Keep the company server running and the companions online. A run missing a machine, Hermes files or managed memory is marked partial. A partial copy cannot replace the company or displace a complete copy from retention.

To restore the company, choose a local, folder or S3 backup in **Settings > Backups**, or upload the archive. Supply the recovery key. Novogent checks versions, contents and access, then takes a complete undo backup before stopping services. It imports the primary home and working folder in isolation and keeps the previous generation. If the switch is interrupted, startup finishes it or rolls it back. Sign in again and renew each companion's code before it can work. Access that ended after the backup was made stays closed: a Bot, a shared conversation or an app somebody has since lost does not come back. Each one is listed in the change log on the Organization page with its own undo. Somebody outside the company whom a Bot no longer lets in by Telegram, WhatsApp or another messaging service stays out until you let them in again, and a routine's webhook you turned off stays off.

To move the company, install matching versions on the new computer with `novogent onboard`. Stop the old company before activating its replacement. Restore the complete backup there with `novogent restore` before anyone creates an account, because a restore refuses a Novogent whose accounts differ from the backup's. The new server keeps its own remote access settings. It cannot know whose access ended since the backup, so at first only the owners have their Bots, and conversations several people shared are closed to everyone. In Organization, open the change log and undo **Bot access closed after a restore on a new computer** to give everybody back what they had in the backup. Then take the Bots from anyone whose access had ended since. For the same reason, everyone who writes to a Bot from a messaging service, you included, asks once more to be let in there, and you turn each routine's webhook on again.

To replace just one failed machine, stop the old copy. In **Settings > Server**, renew the code for the existing machine and copy its installation ID. On the replacement, start the interactive companion installer with an unused local name. Choose restore, provide the full path to the archive, the installation ID and the recovery key, then finish pairing. The replacement needs the same Hermes version and the complete part for that installation. Other homes stay in place.

The same restore runs from the server's terminal, which an installation without a service (`novogent onboard --no-service`) needs, since nothing would start its server again:

```bash
novogent restore novogent-backup-<time>.age
```

It asks for the recovery key (or reads it from `--key-file <path>`). A backup opens without Novogent too, with the `age` tool 1.3 or newer: `age -d -i key.txt novogent-backup-<time>.age | tar -xz`.

The same page works in a container. What is different there is under [Back up](#back-up) and [Restore](#restore).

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
| `NOVOGENT_START_NEW`       | `yes` starts a new, empty company where Novogent refuses to start because the earlier one's data is missing. Remove it once the owner account exists                                                                                                    |
| `HERMES_IMAGE`             | The Hermes image to build on; default `nousresearch/hermes-agent:v1.1.0-desktop`, whose Bots have a screen of their own. The plain tag is about 1 GB smaller                                                                                            |
| `TUNNEL_TOKEN`             | The Cloudflare Tunnel token, for the `tunnel` profile                                                                                                                                                                                                   |

With a Cloudflare Tunnel: create a tunnel in the Cloudflare dashboard (Zero Trust, Networks, Tunnels), add a public hostname whose service is `http://novogent:5831`, put its token in `TUNNEL_TOKEN` and the hostname in `NOVOGENT_URL` (`https://...`), then run `docker compose --profile tunnel up -d --build`.

A model account that Hermes signs in to only from a terminal runs inside the container: `docker compose exec novogent <the command the app shows>`.

### Keep the data

The company lives in the volume `novogent_novogent-data` and nowhere else. The container holds nothing you need.

> **Warning.** `docker compose down -v` deletes that volume, and the company with it. `docker compose down` without `-v` keeps it. Running the image with `docker run` and no `-v <name>:/opt/data` puts the company in a volume without a name, which the next container does not use. Novogent warns about that in its log and on the page that creates the first account.

What Novogent does at a start:

- **The data is missing.** Once a company has an account, Novogent does not start without its database. The log (`docker compose logs novogent`) says what is missing, where it belongs and what to do. When the whole volume is another one, nothing in it tells of the company, so the page that creates the first account asks you to stop if you already had one.
- **A new company on purpose.** Set `NOVOGENT_START_NEW=yes` in `.env`, run `docker compose up -d`, create the owner account, then remove the line and run `docker compose up -d` again.
- **Two servers on one volume.** The second waits up to a minute for the first to stop, then refuses to start.
- **An update that changes the database.** Novogent tries the changes on a copy first and keeps the database as it was beside it, as `novogent.db.before-update-<time>-<last migration>`. The last three stay. If the changes fail, or the disk has no room for the copies, Novogent does not start and the database stays as it was.
- **An older version on a newer database.** Novogent does not start, and the log names the kept database that version can open.

### Back up

Turn on backups in **Settings > Backups** and keep the recovery key it shows once. Novogent then backs itself up every night while it runs. Each backup lies in the same volume as the company and is lost with it, so also set up **Copy to S3 storage** there, or download a backup and keep it on another computer. The page lists what a backup leaves out: the sites Bots are signed in to in their browser, what their tools can download again, and the database of a Honcho you run yourself, which the steps below save.

#### Save the whole volume

This copies everything, browser sign-ins included, and needs Novogent to stop. Run it in `deploy/docker`. It stops Novogent, writes a dated archive into your home folder and stops at the first step that fails:

```bash
(
  set -eu
  umask 077
  volume=novogent_novogent-data
  file="$HOME/novogent-$(date +%Y%m%d-%H%M%S).tar.gz"
  docker volume inspect "$volume" > /dev/null
  docker compose stop novogent
  docker run --rm -v "$volume":/data:ro debian:trixie-slim \
    tar -cz --numeric-owner --exclude='./.replaced-*' -C /data . > "$file.part"
  tar -tzf "$file.part" ./.novogent/data/novogent.db
  mv "$file.part" "$file"
  echo "Saved $file"
)
```

It is done when it prints `Saved` and the archive's name. Then start Novogent again with `docker compose start novogent`, after a failure too. A file that ends in `.part` is not a backup.

The archive holds the company's data and secrets, so keep it private and outside this repository, with a copy on another computer. Keep `deploy/docker/.env` with it.

If you run Honcho for memory, back up its database too, while Novogent is stopped, so both are from the same moment. Run this in the folder of Honcho's compose file:

```bash
(
  set -eu
  umask 077
  volume=honcho_honcho-db
  file="$HOME/honcho-$(date +%Y%m%d-%H%M%S).tar.gz"
  docker volume inspect "$volume" > /dev/null
  docker compose stop
  docker run --rm -v "$volume":/data:ro debian:trixie-slim \
    tar -cz --numeric-owner --exclude='./.replaced-*' -C /data . > "$file.part"
  tar -tzf "$file.part" ./pgdata/PG_VERSION
  mv "$file.part" "$file"
  echo "Saved $file"
)
```

Then run `docker compose start` there. Keep Honcho's own `.env` as well, because its database opens only with the password it was made with. If the volume has another name, `docker volume ls --filter name=honcho-db` shows it.

### Update

1. In `deploy/docker`, keep the image you run now and build the new one. Novogent keeps running meanwhile:

   ```bash
   docker image tag novogent:local novogent:previous && git pull --ff-only && docker compose build
   ```

2. [Save the whole volume](#save-the-whole-volume). Go on only when it printed `Saved`. A backup from the app is no substitute here, because only the version that made it restores it.
3. Start the new version and watch its first start:

   ```bash
   docker compose up -d && docker compose logs -f novogent
   ```

With a Cloudflare Tunnel, write `docker compose --profile tunnel up -d` instead.

### Go back to the version before

An older version cannot open a database a newer one changed, so the database goes back with it. What people and Bots recorded in Novogent since the update is then missing. Hermes's own data stays as it is now; to take that back too, [put back](#put-back-the-whole-volume) the archive from before the update.

1. List the kept databases and pick the one from the time of the update:

   ```bash
   docker run --rm -v novogent_novogent-data:/data:ro debian:trixie-slim ls -l /data/.novogent/data
   ```

2. Put its name in the third line and run this in `deploy/docker`. The database in use moves to a folder named `replaced-<time>` beside it:

   ```bash
   (
     set -eu
     copy=novogent.db.before-update-PUT-THE-REST-OF-THE-NAME-HERE
     docker image inspect novogent:previous > /dev/null
     docker compose stop novogent
     docker run --rm -e COPY="$copy" -v novogent_novogent-data:/data debian:trixie-slim sh -euc '
       cd /data/.novogent/data
       test -s "$COPY"
       aside="replaced-$(date +%Y%m%d-%H%M%S)"
       mkdir "$aside"
       for file in novogent.db novogent.db-wal novogent.db-shm novogent.db-journal; do
         if [ -e "$file" ]; then mv "$file" "$aside/"; fi
       done
       cp -p "$COPY" novogent.db
     '
     docker image tag novogent:previous novogent:local
     docker compose up -d --no-build
   )
   ```

If the update changed nothing in the database, there is no copy from its time. Then `docker image tag novogent:previous novogent:local && docker compose up -d --no-build` is enough.

### Restore

A backup from **Settings > Backups** ends in `.age` and goes back only under the Novogent and Hermes versions that made it, so update afterwards. Novogent checks the versions before it changes anything and says so when they differ. It also refuses a backup from before an account, a sign-in or a Bot was added, changed or removed here, so that nobody gets back access they lost. Such a backup goes into a new, empty Novogent, as below.

**In the company you have.** Choose the backup in **Settings > Backups** and enter the recovery key. Novogent opens and checks it, backs up what is there now, and stops. The container starts again and puts the backup in place before Novogent opens. If the container is stopped or killed meanwhile, the next start goes back to the data as it was and tries again, three times at most. If the restore fails, the company stays as it was and the page says why. The data it replaced stays in the volume until the next restore.

The container has to start again for this. `restart: unless-stopped` in the compose file does that. With `restart: "no"` it stays stopped, and the restore happens when you run `docker compose up -d`.

**In a new, empty container.** Stop the old server first, so the company never runs twice. Set up the new container with the version that made the backup and wait until its page opens. Do not create an account. If you set `BETTER_AUTH_SECRET` yourself, give the new container the same value. Then run this in `deploy/docker` with the backup's name:

```bash
docker compose exec -T --user hermes novogent sh -c 'umask 077; cat > /tmp/restore.age' < novogent-backup-PUT-THE-TIME-HERE.age &&
  docker compose exec --user hermes novogent novogent restore /tmp/restore.age
```

It asks for the recovery key. The command ends when the container stops, and `docker compose logs -f novogent` says when the backup is restored. Then sign in with the account from the backup. Bots and people get their access back as described under [moving to another computer](#backups-and-moving-to-another-computer).

**When Novogent refuses to start because its data is missing.** Set `NOVOGENT_START_NEW=yes` in `.env`, run `docker compose up -d`, and restore as in a new container before you create an account. Then remove the line and run `docker compose up -d` again.

#### Put back the whole volume

This is for an archive from [Save the whole volume](#save-the-whole-volume). Use the version that made it, or a newer one. On a new server, clone this repository, put your `.env` into `deploy/docker` and stop the old server first, so the company never runs twice.

Put the archive's name in the third line and run this in `deploy/docker`. What the volume held moves to `.replaced-<time>` inside it:

```bash
(
  set -eu
  file="$HOME/novogent-PUT-THE-TIME-HERE.tar.gz"
  volume=novogent_novogent-data
  tar -tzf "$file" ./.novogent/data/novogent.db
  docker compose stop novogent
  docker compose up --no-start novogent
  docker run --rm -i -v "$volume":/data debian:trixie-slim sh -euc '
    aside="/data/.replaced-$(date +%Y%m%d-%H%M%S)"
    mkdir "$aside"
    find /data -mindepth 1 -maxdepth 1 ! -name ".replaced-*" -exec mv -t "$aside" {} +
    tar -xzp --numeric-owner -f - -C /data
  ' < "$file"
  docker compose up -d
)
```

Restore Honcho's archive the same way in its own folder, before you start Novogent: set `volume` to its volume, check for `./pgdata/PG_VERSION` instead of the database, and leave the word `novogent` off the `docker compose` lines.

Sign in and look around. When everything is there, delete what was replaced, because it takes room: `docker run --rm -v novogent_novogent-data:/data debian:trixie-slim sh -c 'rm -rf /data/.replaced-*'`.

## Coolify

1. Add a resource from this repository and choose the Docker Compose build pack.
2. Set **Base Directory** to `/deploy/coolify` and **Docker Compose Location** to `/compose.yaml`.
3. Deploy. Coolify gives the service a domain (change it on the service before the first deploy if you want your own) and passes it to Novogent as `NOVOGENT_URL`.
4. The owner code is `SERVICE_PASSWORD_OWNER` in the resource's environment variables. Open `https://<domain>/login`, enter it and create the owner account.

Coolify's proxy serves the address over HTTPS, so passkeys and notifications work. The data lives in the `novogent-data` volume. What Novogent does with it at a start is under [Keep the data](#keep-the-data).

> **Warning.** Coolify finds the volume by its name. Rename the storage, change `novogent-data` in the compose file, or add the resource a second time, and the next deployment starts with an empty volume. The old one stays on the server. If the page asks you to create the first account of a company you already have, do not: put the old name back and deploy again. When you delete a resource, Coolify also deletes its volumes unless you clear that choice. A clone starts empty unless you choose **Clone volume data**.

Under **Advanced > Operations**, set **Stop Grace Period (seconds)** to `60` where Coolify shows it, so the server can finish its work. On the server, leave **Delete Unused Volumes** off.

### Back up on Coolify

Turn on backups in **Settings > Backups** and set up **Copy to S3 storage** there, as under [Back up](#back-up). To save the whole volume too, use Coolify's own backups:

1. Open the resource, then **Backups**. Under **Storage backups**, press **Add**.
2. As **Backup target**, choose the volume whose name ends in `novogent-data`. Set **Frequency** to `daily` and press **Create schedule**.
3. Under **General > Backup schedule**, set **Archive behavior** to **Stop containers during archive**. A copy made while Novogent writes can be damaged.
4. Turn on **S3** and choose a storage, because without it the archives lie on the same server as the company. Press **Save changes**.
5. Press **Back up now** and check that **Executions** shows **Success**.
6. Do the same for the `honcho-db` volume if you run Honcho on Coolify.

Back up before each deployment of a new version.

To restore a backup from **Settings > Backups**, follow [Restore](#restore). If Coolify does not start the container again by itself, press **Restart** on the resource. For a new, empty container, open a terminal on the server, find its name with `docker ps --filter name=novogent`, and run:

```bash
docker exec -i --user hermes <container> sh -c 'umask 077; cat > /tmp/restore.age' < novogent-backup-PUT-THE-TIME-HERE.age &&
  docker exec -it --user hermes <container> novogent restore /tmp/restore.age
```

To put back an archive of the whole volume, stop the resource in Coolify and download the archive. Coolify has no button that puts it back. On the server, `docker volume ls --filter name=novogent-data` shows the volume's name. List the archive with `tar -tzf <archive>` to see whether its files start at `./` or in a folder. For files at `./`, use the block under [Put back the whole volume](#put-back-the-whole-volume) with that volume name and without its `docker compose` lines, then deploy the resource. If they are in a folder, add `--strip-components=1` to the second `tar`, and leave out the first, which looks for the database at `./`.

To go back to an earlier version, stop the resource, put the kept database back with the `docker run` part under [Go back to the version before](#go-back-to-the-version-before) and the volume's name on your server, then deploy the earlier commit.

## Memory (Honcho)

Memory is optional. With it on, Bots remember the company, each group, each person and their own work, and recall only what each message needs ([ADR-026](../.agents/skills/novogent/decisions/026-memory-on-honcho.md)). It needs a [Honcho](https://github.com/plastic-labs/honcho) on the machine Novogent runs on; [honcho/compose.yaml](honcho/compose.yaml) runs one with its database, on Docker Compose or as a Coolify Docker Compose resource.

Honcho's own work (reading conversations, keeping memory short, answering questions about it, finding facts) runs on models the company picks in Novogent, through the model services Hermes already has, and shows as Memory on the Usage page.

On Linux and macOS with Docker and Compose, Novogent sets Honcho up itself, and the main Bot does it for an owner who asks: `novogent onboard` offers to download it (`--memory` or `--no-memory` answers without asking), and Settings, Memory has Set up memory once both of memory's models are picked. Novogent writes this compose file (on macOS with a network of its own instead of the machine's) and its own secrets to `honcho/` in the installation folder, starts it as the Compose project `novogent-honcho`, connects it and turns memory on; `novogent update` brings it to the version's images, `novogent status` reports it, and `novogent uninstall` removes its containers (`--purge` its database too). The steps below are for a Honcho run by hand on Linux or by a platform such as Coolify:

1. In Novogent, open Settings, Memory as the owner and choose the thinking model (a small one is enough) and the search model. Connect a service that makes embeddings under Settings, Models first, such as OpenRouter: the search model's sheet lists that service's embedding models with their prices and suggests one (`qwen/qwen3-embedding-8b` on OpenRouter), and a model it does not list can be typed by name. Honcho asks the search model for 1536 dimensions (`HONCHO_EMBEDDING_DIMENSIONS`, fixed when its database is made), so Novogent tries the model at that size and keeps it only if it answers in it. Pick it once: facts kept with one model are found poorly by another.
2. Copy the model address and the model key under For Honcho's settings, and set them with two secrets of your own in the compose file's environment: `NOVOGENT_MODEL_ADDRESS`, `NOVOGENT_MODEL_KEY`, `HONCHO_DB_PASSWORD` and `HONCHO_JWT_SECRET` (a long random value).
3. Start it. Honcho listens on `http://127.0.0.1:5836` and its database on `127.0.0.1:5837`; every container uses the machine's network, because the model route answers this machine only, and nothing listens on another interface. The database keeps the `HONCHO_DB_PASSWORD` it was made with and asks every connection for it, so do not change the value afterwards.

   Start it from the same folder each time. Docker names the database's volume after the folder (`honcho_honcho-db` for `deploy/honcho`), so a start from another folder, or with another `-p` name, makes an empty one. To move the file, find the old name with `docker volume ls --filter name=honcho-db` and start it with `docker compose -p <the part before _honcho-db> up -d`. `docker compose down -v` deletes the volume and all of memory.

4. Make a key for each of two workspaces, a shared one and this computer's own. Each is a JWT signed with `HONCHO_JWT_SECRET`; Novogent refuses an admin key:

   ```bash
   node -e 'const c=require("crypto"),b=x=>Buffer.from(JSON.stringify(x)).toString("base64url"),h=b({alg:"HS256",typ:"JWT"})+"."+b({t:new Date().toISOString(),w:process.argv[2]});console.log(h+"."+c.createHmac("sha256",process.argv[1]).update(h).digest("base64url"))' "$HONCHO_JWT_SECRET" novogent-company
   ```

   Run it again with `novogent-private` for the second.

5. In Settings, Memory, enter `http://127.0.0.1:5836`, both workspaces and their keys, and turn memory on. Novogent makes the Memory Bot, which reviews the day's conversations every night at 03:00.

### Honcho on another server, on Coolify or as a service

The model route answers its own machine only, so a Honcho on another machine, or beside a Novogent that runs in a container, needs a model service's key of its own. [The guide's compose file](../hermes-plugin/skills/guide/assets/honcho/compose.yaml) runs one behind HTTPS: as a Docker Compose Empty resource on Coolify, or with [https.yaml](../hermes-plugin/skills/guide/assets/honcho/https.yaml) on a server with Docker. Its first lines name the settings, and `/app/.venv/bin/python -c "$NOVOGENT_KEYS"` in its `honcho` container prints the two workspaces and their keys. [Honcho's hosted service](https://honcho.dev) is `https://api.honcho.dev`, with two workspaces and a key limited to each from app.honcho.dev. The main Bot offers all of these when it sets memory up.
