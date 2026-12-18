import { createHash, createHmac, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { portFree } from "../detect/system";
import { defaultHome } from "../layout";
import { run, runStreaming, which, type RunResult } from "../run";
import { readEnvFile, writeEnvFile } from "../state";

// Honcho, the memory service of ADR-026, run by Novogent in Docker on the machine it runs on. The
// server's Settings, Memory and `novogent onboard` both set it up here; update and uninstall follow.

/**
 * The compose file Novogent runs Honcho with. deploy/honcho/compose.yaml is the same file for a
 * Honcho run by hand or by a platform, and a test refuses the two drifting apart.
 */
export const HONCHO_COMPOSE = `# Honcho for Novogent's memory (ADR-026), on the machine Novogent runs on. On Linux Novogent writes
# this same file and runs it itself (Settings, Memory); the steps below are for running it by hand.
#
# Honcho's own model work goes to the Novogent server's model route, which answers on loopback
# only, so every container shares the machine's network and listens on 127.0.0.1: nothing here is
# reachable from outside.
#
# Settings, Memory in Novogent shows the model route's address and key. Set:
#   HONCHO_DB_PASSWORD     a password for Honcho's database
#   HONCHO_JWT_SECRET      a long random secret; Novogent's admin key is signed with it
#   NOVOGENT_MODEL_ADDRESS  the address Settings, Memory shows (http://127.0.0.1:5831/memory-model/v1)
#   NOVOGENT_MODEL_KEY      the key Settings, Memory shows
# Then turn memory on in Settings, Memory with http://127.0.0.1:5836 and an admin key: a JWT of
# {"t":"<now>","ad":true} signed with HONCHO_JWT_SECRET (HS256), as deploy/README.md shows.

x-honcho: &honcho
  image: ghcr.io/plastic-labs/honcho@sha256:eb906a2d251aa48b22347e4465b40785ea7a84e2bfd1105780416bf1f0121099 # v3.6.0
  restart: unless-stopped
  network_mode: host
  environment: &honcho-env
    DB_CONNECTION_URI: postgresql+psycopg://honcho:\${HONCHO_DB_PASSWORD}@127.0.0.1:\${HONCHO_DB_PORT:-5837}/honcho
    CACHE_ENABLED: "false"
    PYTHON_DOTENV_DISABLED: "1"
    HONCHO_CONFIG_TOML_DISABLED: "1"
    AUTH_USE_AUTH: "true"
    AUTH_JWT_SECRET: \${HONCHO_JWT_SECRET}
    # Honcho sends every feature to its OpenAI transport by default; the route maps each call to
    # the model the company picked, so the model names Honcho sends do not matter.
    LLM_OPENAI_BASE_URL: \${NOVOGENT_MODEL_ADDRESS:-http://127.0.0.1:5831/memory-model/v1}
    LLM_OPENAI_API_KEY: \${NOVOGENT_MODEL_KEY}
    EMBEDDING_MODEL_CONFIG__OVERRIDES__BASE_URL: \${NOVOGENT_MODEL_ADDRESS:-http://127.0.0.1:5831/memory-model/v1}
    # Set, the size is asked of the embedding model with each call, so a model whose own vectors are
    # larger (Qwen3 Embedding, Gemini) answers in it. The database is made with it on first start.
    EMBEDDING_VECTOR_DIMENSIONS: \${HONCHO_EMBEDDING_DIMENSIONS:-1536}

services:
  database:
    image: pgvector/pgvector@sha256:e0b617fffc06dd37323ee99873c7a8683f19f1dce34633670262b0113ce32638 # pg15
    restart: unless-stopped
    network_mode: host
    command:
      - postgres
      - -c
      - listen_addresses=127.0.0.1
      - -c
      - port=\${HONCHO_DB_PORT:-5837}
      - -c
      - max_connections=200
    environment:
      POSTGRES_DB: honcho
      POSTGRES_USER: honcho
      POSTGRES_PASSWORD: \${HONCHO_DB_PASSWORD}
      PGDATA: /var/lib/postgresql/data/pgdata
    volumes:
      - honcho-db:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -p \${HONCHO_DB_PORT:-5837} -U honcho -d honcho"]
      interval: 5s
      timeout: 5s
      retries: 20

  api:
    <<: *honcho
    entrypoint:
      - sh
      - -c
      - /app/.venv/bin/python scripts/provision_db.py && exec /app/.venv/bin/fastapi run --host 127.0.0.1 --port \${HONCHO_PORT:-5836} src/main.py
    depends_on:
      database:
        condition: service_healthy
    healthcheck:
      test:
        - CMD
        - /app/.venv/bin/python
        - -c
        - import os, urllib.request; urllib.request.urlopen(f"http://127.0.0.1:{os.environ.get('HONCHO_PORT', '5836')}/health", timeout=2).read()
      interval: 5s
      timeout: 5s
      retries: 40
      start_period: 20s
    environment:
      <<: *honcho-env
      HONCHO_PORT: \${HONCHO_PORT:-5836}

  deriver:
    <<: *honcho
    entrypoint: ["/app/.venv/bin/python", "-m", "src.deriver"]
    depends_on:
      api:
        condition: service_healthy

volumes:
  honcho-db:
`;

/**
 * The size of the vectors Honcho keeps and asks the search model for, fixed when its database is
 * made; the compose file's default above is the same number.
 */
export const HONCHO_DIMENSIONS = 1536;

/** What keeps Novogent from running Honcho on this machine. */
export type HonchoProblem =
  | "unsupported"
  | "noDocker"
  | "dockerStopped"
  | "dockerDenied"
  | "portsBusy"
  | "download"
  | "start"
  | "timeout"
  | "database";

/** A setup that stopped at something the person settles; `problem` says what. */
export class HonchoError extends Error {
  override name = "HonchoError";
  constructor(
    readonly problem: HonchoProblem,
    message: string,
  ) {
    super(message);
  }
}

export type DockerState = "missing" | "stopped" | "denied" | "ready";

/** The steps a setup reports as it goes. */
export type HonchoStep = "download" | "start" | "wait";

/**
 * Whether Novogent runs Honcho itself on this system. Honcho reaches the server's model route on
 * loopback, which a container shares only with host networking; Docker Desktop on macOS and
 * Windows offers it only behind a Docker account and a setting the person turns on.
 */
export const honchoSupported = (platform: NodeJS.Platform = process.platform): boolean =>
  platform === "linux";

/** Whether Docker with Compose is here and answers this user. */
export async function detectDocker(): Promise<DockerState> {
  const docker = which("docker");
  if (!docker) return "missing";
  const compose = await run(docker, ["compose", "version"], { timeoutMs: 15_000 });
  if (!compose.ok) return "missing";
  const info = await run(docker, ["info", "--format", "{{.ServerVersion}}"], {
    timeoutMs: 15_000,
  });
  if (info.ok && info.stdout.trim()) return "ready";
  return /permission denied/i.test(`${info.stderr}\n${info.stdout}`) ? "denied" : "stopped";
}

/** Where an installation keeps its Honcho: the compose file and its settings, owner-only. */
export function honchoFiles(home: string) {
  const folder = join(home, "honcho");
  return { folder, compose: join(folder, "compose.yaml"), env: join(folder, "honcho.env") };
}

/** Whether Novogent set Honcho up in this installation. */
export const honchoInstalled = (home: string): boolean => existsSync(honchoFiles(home).env);

/**
 * The Compose project: `novogent-honcho` for the default installation, with the same suffix as the
 * services for another one, so two installations on one machine never share containers.
 */
export function honchoProject(home: string): string {
  if (home === defaultHome({})) return "novogent-honcho";
  return `novogent-honcho-${createHash("sha256").update(home).digest("hex").slice(0, 6)}`;
}

/** Honcho's ports beside the server's: 5836 and 5837 for 5831, after the webhook's 5835. */
export const honchoPorts = (serverPort: number) => ({ api: serverPort + 5, db: serverPort + 6 });

/** The admin key Novogent uses: a JWT Honcho accepts for every workspace, signed with its secret. */
export function honchoAdminKey(secret: string, now = new Date()): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const signed = `${part({ alg: "HS256", typ: "JWT" })}.${part({ t: now.toISOString(), ad: true })}`;
  return `${signed}.${createHmac("sha256", secret).update(signed).digest("base64url")}`;
}

const SETTINGS_HEADER =
  "Honcho for Novogent's memory, written by Novogent; Settings, Memory and `novogent update` rewrite it.";

function composeArgs(home: string, args: readonly string[]): string[] {
  const files = honchoFiles(home);
  return [
    "compose",
    "--project-name",
    honchoProject(home),
    "--project-directory",
    files.folder,
    "--file",
    files.compose,
    "--env-file",
    files.env,
    ...args,
  ];
}

function compose(home: string, args: readonly string[], timeoutMs: number): Promise<RunResult> {
  return run(which("docker") ?? "docker", composeArgs(home, args), { timeoutMs });
}

const tail = (result: RunResult) =>
  (result.stderr || result.stdout).trim().split("\n").slice(-5).join("\n");

async function requireDocker(): Promise<void> {
  if (!honchoSupported()) throw new HonchoError("unsupported", "Not run here on this system");
  const docker = await detectDocker();
  if (docker === "missing") throw new HonchoError("noDocker", "Docker with Compose is missing");
  if (docker === "stopped") throw new HonchoError("dockerStopped", "Docker does not answer");
  if (docker === "denied") throw new HonchoError("dockerDenied", "Docker refuses this user");
}

/**
 * Writes the compose file and the settings: secrets and ports made once and kept on every later
 * run, so the database Honcho made at its first start stays its own.
 */
async function writeFiles(
  home: string,
  serverPort: number,
  model: { address: string; key: string } | null,
): Promise<Record<string, string>> {
  const files = honchoFiles(home);
  mkdirSync(files.folder, { recursive: true, mode: 0o700 });
  chmodSync(files.folder, 0o700);
  const kept = readEnvFile(files.env);
  const first = !kept.HONCHO_JWT_SECRET;
  const ports = honchoPorts(serverPort);
  if (first && !((await portFree(ports.api)) && (await portFree(ports.db))))
    throw new HonchoError("portsBusy", `Port ${ports.api} or ${ports.db} is taken`);
  const settings: Record<string, string> = {
    HONCHO_DB_PASSWORD: kept.HONCHO_DB_PASSWORD ?? randomBytes(24).toString("base64url"),
    HONCHO_JWT_SECRET: kept.HONCHO_JWT_SECRET ?? randomBytes(32).toString("base64url"),
    HONCHO_PORT: kept.HONCHO_PORT ?? String(ports.api),
    HONCHO_DB_PORT: kept.HONCHO_DB_PORT ?? String(ports.db),
    // Fixed when the database is made; a model that makes larger vectors is asked for this size.
    HONCHO_EMBEDDING_DIMENSIONS: kept.HONCHO_EMBEDDING_DIMENSIONS ?? String(HONCHO_DIMENSIONS),
    ...(model
      ? { NOVOGENT_MODEL_ADDRESS: model.address, NOVOGENT_MODEL_KEY: model.key }
      : {
          ...(kept.NOVOGENT_MODEL_ADDRESS
            ? { NOVOGENT_MODEL_ADDRESS: kept.NOVOGENT_MODEL_ADDRESS }
            : {}),
          ...(kept.NOVOGENT_MODEL_KEY ? { NOVOGENT_MODEL_KEY: kept.NOVOGENT_MODEL_KEY } : {}),
        }),
  };
  writeFileSync(files.compose, HONCHO_COMPOSE, { mode: 0o644 });
  writeEnvFile(files.env, settings, SETTINGS_HEADER);
  return settings;
}

async function waitForHealth(url: string, timeoutMs: number): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const answer = await fetch(`${url}/health`, { signal: AbortSignal.timeout(3_000) });
      if (answer.ok) return true;
    } catch {
      // Not up yet: the database is made on the first start.
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  return false;
}

export interface HonchoSetup {
  /** The server's port, beside which Honcho takes its own on the first setup. */
  serverPort: number;
  /** The model route Honcho's work runs on; null only prepares the files and the images. */
  model: { address: string; key: string } | null;
  step?: (step: HonchoStep) => void;
}

/**
 * Sets Honcho up in this installation, or brings it to this version and these models again: the
 * files, the images (minutes on a first download), the containers, and an answer from Honcho.
 * Without a model it stops after the images, as `novogent onboard` does before a model is picked.
 * Returns Honcho's address and a fresh admin key, or null when it only prepared.
 */
export async function setUpHoncho(
  home: string,
  setup: HonchoSetup,
): Promise<{ url: string; adminKey: string } | null> {
  await requireDocker();
  const settings = await writeFiles(home, setup.serverPort, setup.model);
  setup.step?.("download");
  const pulled = await compose(home, ["pull", "--quiet"], 30 * 60_000);
  if (!pulled.ok) throw new HonchoError("download", `compose pull: ${tail(pulled)}`);
  if (!setup.model) return null;
  setup.step?.("start");
  const started = await compose(home, ["up", "--detach", "--remove-orphans"], 5 * 60_000);
  if (!started.ok) throw new HonchoError("start", `compose up: ${tail(started)}`);
  setup.step?.("wait");
  const url = `http://127.0.0.1:${settings.HONCHO_PORT}`;
  if (!(await waitForHealth(url, 5 * 60_000)))
    throw new HonchoError("timeout", `No answer from ${url}/health`);
  return { url, adminKey: honchoAdminKey(settings.HONCHO_JWT_SECRET ?? "") };
}

/**
 * Brings a Honcho Novogent set up to this version's compose file and images, as `novogent update`
 * does; one that was only prepared gets the file and the images.
 */
export async function refreshHoncho(
  home: string,
  serverPort: number,
): Promise<"absent" | "updated" | "failed"> {
  if (!honchoInstalled(home)) return "absent";
  const kept = readEnvFile(honchoFiles(home).env);
  const model =
    kept.NOVOGENT_MODEL_ADDRESS && kept.NOVOGENT_MODEL_KEY
      ? { address: kept.NOVOGENT_MODEL_ADDRESS, key: kept.NOVOGENT_MODEL_KEY }
      : null;
  try {
    await setUpHoncho(home, { serverPort, model });
    return "updated";
  } catch {
    return "failed";
  }
}

/** Whether Honcho's server runs; null when Novogent did not set one up here or Docker cannot say. */
export async function honchoRunning(home: string): Promise<boolean | null> {
  if (!honchoInstalled(home) || (await detectDocker()) !== "ready") return null;
  const listed = await compose(home, ["ps", "--status", "running", "--services"], 30_000);
  if (!listed.ok) return null;
  return listed.stdout.split("\n").some((line) => line.trim() === "api");
}

/**
 * Removes the containers of a Honcho Novogent set up; `purge` also deletes its database and
 * settings, which otherwise stay for the next setup to find.
 */
export async function removeHoncho(home: string, purge: boolean): Promise<void> {
  if (!honchoInstalled(home)) return;
  if ((await detectDocker()) === "ready")
    await compose(home, purge ? ["down", "--volumes"] : ["down"], 5 * 60_000);
  if (purge) rmSync(honchoFiles(home).folder, { recursive: true, force: true });
}

/** The database tool's connection to Honcho's database, inside its own container. */
function inDatabase(home: string, tool: string, args: readonly string[]): string[] {
  const port = readEnvFile(honchoFiles(home).env).HONCHO_DB_PORT ?? "5837";
  return composeArgs(home, [
    "exec",
    "-T",
    "database",
    tool,
    "-h",
    "127.0.0.1",
    "-p",
    port,
    "-U",
    "honcho",
    "-d",
    "honcho",
    ...args,
  ]);
}

/** Writes Honcho's database to `file` in PostgreSQL's own format, read while Honcho runs. */
export async function dumpHoncho(home: string, file: string): Promise<void> {
  const dumped = await runStreaming(
    which("docker") ?? "docker",
    inDatabase(home, "pg_dump", ["--format=custom"]),
    { output: file },
    30 * 60_000,
  );
  if (!dumped.ok) throw new HonchoError("database", `pg_dump: ${tail(dumped)}`);
}

export interface HonchoRestore {
  /** The settings Honcho ran with where the backup was made: its secrets and ports. */
  settings: Record<string, string>;
  /** The database, as `dumpHoncho` wrote it. */
  dump: string;
  /** This installation's server port, which memory's model address names. */
  serverPort: number;
  step?: (step: HonchoStep) => void;
}

/**
 * Puts a backed-up Honcho in place of this installation's: its settings (the secret its admin key
 * is signed with stays the same), a new database filled from the dump, and Honcho started on it.
 * The model address is moved to this server's port. Returns Honcho's address.
 */
export async function restoreHoncho(home: string, restore: HonchoRestore): Promise<string> {
  await requireDocker();
  if (honchoInstalled(home)) await compose(home, ["down", "--volumes"], 5 * 60_000);
  const ports = [restore.settings.HONCHO_PORT, restore.settings.HONCHO_DB_PORT].map(Number);
  for (const port of ports)
    if (!Number.isInteger(port) || !(await portFree(port)))
      throw new HonchoError("portsBusy", `Port ${port} is taken`);
  const settings = { ...restore.settings };
  const model = settings.NOVOGENT_MODEL_ADDRESS ? URL.parse(settings.NOVOGENT_MODEL_ADDRESS) : null;
  if (model) {
    model.port = String(restore.serverPort);
    settings.NOVOGENT_MODEL_ADDRESS = model.href.replace(/\/$/, "");
  }
  const files = honchoFiles(home);
  mkdirSync(files.folder, { recursive: true, mode: 0o700 });
  chmodSync(files.folder, 0o700);
  writeFileSync(files.compose, HONCHO_COMPOSE, { mode: 0o644 });
  writeEnvFile(files.env, settings, SETTINGS_HEADER);

  restore.step?.("download");
  const pulled = await compose(home, ["pull", "--quiet"], 30 * 60_000);
  if (!pulled.ok) throw new HonchoError("download", `compose pull: ${tail(pulled)}`);
  restore.step?.("start");
  const database = await compose(home, ["up", "--detach", "--wait", "database"], 5 * 60_000);
  if (!database.ok) throw new HonchoError("start", `compose up database: ${tail(database)}`);
  const docker = which("docker") ?? "docker";
  const filled = await runStreaming(
    docker,
    inDatabase(home, "pg_restore", ["--no-owner", "--exit-on-error"]),
    { input: restore.dump },
    30 * 60_000,
  );
  if (!filled.ok) throw new HonchoError("database", `pg_restore: ${tail(filled)}`);
  const started = await compose(home, ["up", "--detach", "--remove-orphans"], 5 * 60_000);
  if (!started.ok) throw new HonchoError("start", `compose up: ${tail(started)}`);
  restore.step?.("wait");
  const url = `http://127.0.0.1:${settings.HONCHO_PORT}`;
  if (!(await waitForHealth(url, 5 * 60_000)))
    throw new HonchoError("timeout", `No answer from ${url}/health`);
  return url;
}

/** The address of the Honcho Novogent set up here, for a status line; null when there is none. */
export function honchoAddress(home: string): string | null {
  if (!honchoInstalled(home)) return null;
  const port = readEnvFile(honchoFiles(home).env).HONCHO_PORT;
  return port ? `http://127.0.0.1:${port}` : null;
}
