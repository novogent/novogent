import { createHash, createHmac, randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";

import { z } from "zod";

import { portFree } from "../detect/system";
import { defaultHome } from "../layout";
import { run, runStreaming, which, type RunResult } from "../run";
import { readEnvFile, writeAtomic, writeEnvFile } from "../state";

// Honcho, the memory service of ADR-026, run by Novogent in Docker on the machine it runs on. The
// server's Settings, Memory and `novogent onboard` both set it up here; update and uninstall follow.

/**
 * Python that succeeds only when the api container's own server holds Honcho's port and answers.
 * The port is on the machine's loopback, where any local account can answer `/health` instead.
 */
const OWN_ANSWER = `import os, urllib.request
port = int(os.environ.get("HONCHO_PORT", "5836"))
own = [os.readlink(f"/proc/1/fd/{fd}") for fd in os.listdir("/proc/1/fd")]
rows = [line.split() for line in open("/proc/net/tcp")]
assert any(row[1] == f"0100007F:{port:04X}" and row[3] == "0A" and f"socket:[{row[9]}]" in own for row in rows)
urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=2).read()`;

/**
 * The compose file Novogent runs Honcho with. deploy/honcho/compose.yaml is the same file for a
 * Honcho run by hand or by a platform, and a test refuses the two drifting apart.
 */
const HOST_COMPOSE = `# Honcho for Novogent's memory (ADR-026), on the machine Novogent runs on. On Linux Novogent writes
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
  # SCRAM proves the database to Honcho too, so another program on the port never gets the password.
  environment: &honcho-env
    DB_CONNECTION_URI: postgresql+psycopg://honcho:\${HONCHO_DB_PASSWORD}@127.0.0.1:\${HONCHO_DB_PORT:-5837}/honcho?require_auth=scram-sha-256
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
    # The image trusts 127.0.0.1 without a password, and here that is the machine's own loopback. These
    # rules replace the image's at every start, so a database made earlier asks for it as well.
    entrypoint:
      - sh
      - -c
      - |
        {
          echo 'local all all trust'
          echo 'host all all 127.0.0.1/32 scram-sha-256'
        } > /etc/postgresql/pg_hba.conf && exec docker-entrypoint.sh "$$@"
      - database
    command:
      - postgres
      - -c
      - hba_file=/etc/postgresql/pg_hba.conf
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
        # Healthy only while this container's own server holds the port, not whoever answers on it.
        - |
          ${OWN_ANSWER.split("\n").join("\n          ")}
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
 * What differs on macOS, where Docker runs in a virtual machine: the containers share a network of
 * their own instead of the computer's, only Honcho's port is published and on 127.0.0.1 alone, and
 * the model route is reached through the name Docker gives the computer.
 */
const MAC_COMPOSE: readonly (readonly [find: string, put: string, times: number])[] = [
  [
    "# only, so every container shares the machine's network and listens on 127.0.0.1: nothing here is\n# reachable from outside.",
    "# only. On macOS Docker hands a container's call to host.docker.internal over on loopback, and only\n# Honcho's own port is published, on 127.0.0.1: nothing here is reachable from outside.",
    1,
  ],
  ["\n  network_mode: host", "", 1],
  ["\n    network_mode: host", "", 1],
  ["@127.0.0.1:${HONCHO_DB_PORT", "@database:${HONCHO_DB_PORT", 1],
  ["host all all 127.0.0.1/32 scram-sha-256", "host all all all scram-sha-256", 1],
  ["listen_addresses=127.0.0.1", "listen_addresses=*", 1],
  ["fastapi run --host 127.0.0.1", "fastapi run --host 0.0.0.0", 1],
  ["0100007F:", "00000000:", 1],
  ["http://127.0.0.1:5831/memory-model", "http://host.docker.internal:5831/memory-model", 3],
  [
    "    depends_on:\n      database:",
    '    ports:\n      - "127.0.0.1:${HONCHO_PORT:-5836}:${HONCHO_PORT:-5836}"\n    depends_on:\n      database:',
    1,
  ],
];

/** `text` as it reads on `platform`; a part that is no longer there stops here, not in Docker. */
function onPlatform(text: string, platform: NodeJS.Platform, parts = MAC_COMPOSE): string {
  if (platform !== "darwin") return text;
  return parts.reduce((at, [find, put, times]) => {
    const pieces = at.split(find);
    if (pieces.length !== times + 1) throw new Error(`Honcho's compose file changed at: ${find}`);
    return pieces.join(put);
  }, text);
}

/**
 * Where Docker Desktop and Homebrew put Docker on a Mac. The server's PATH is the one its
 * installation wrote, so a Docker installed since then is not on it.
 */
const dockerFolders = (): readonly string[] =>
  process.platform === "darwin" ? ["/usr/local/bin", "/opt/homebrew/bin"] : [];

const dockerProgram = () => which("docker", dockerFolders());

/** Docker starts helpers of its own by name, such as the one that keeps its sign-ins. */
const dockerEnv = (): NodeJS.ProcessEnv => ({
  ...process.env,
  PATH: [process.env.PATH, ...dockerFolders()].filter(Boolean).join(delimiter),
});

/** The compose file for this system; on Linux the one deploy/honcho ships. */
export const honchoCompose = (platform: NodeJS.Platform = process.platform): string =>
  onPlatform(HOST_COMPOSE, platform);

const ownAnswer = () => onPlatform(OWN_ANSWER, process.platform, [["0100007F:", "00000000:", 1]]);

/** The model route's address as a container reaches it: on macOS its own 127.0.0.1 is not the Mac's. */
const fromContainer = (address: string): string =>
  process.platform === "darwin"
    ? address.replace("//127.0.0.1:", "//host.docker.internal:")
    : address.replace("//host.docker.internal:", "//127.0.0.1:");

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
 * loopback: with host networking on Linux, and on macOS through `host.docker.internal`, whose calls
 * Docker makes from the Mac itself. Nobody has run it on Windows.
 */
export const honchoSupported = (platform: NodeJS.Platform = process.platform): boolean =>
  platform === "linux" || platform === "darwin";

/** Whether Docker with Compose is here and answers this user. */
export async function detectDocker(): Promise<DockerState> {
  const docker = dockerProgram();
  if (!docker) return "missing";
  const compose = await run(docker, ["compose", "version"], {
    env: dockerEnv(),
    timeoutMs: 15_000,
  });
  if (!compose.ok) return "missing";
  const info = await run(docker, ["info", "--format", "{{.ServerVersion}}"], {
    timeoutMs: 15_000,
  });
  if (info.ok && info.stdout.trim()) return "ready";
  return /permission denied/i.test(`${info.stderr}\n${info.stdout}`) ? "denied" : "stopped";
}

const generation = z.string().regex(/^[0-9a-f]{32}$/);
const projectFile = (home: string) => join(home, "honcho", "project");
const journalFile = (home: string) => join(home, "honcho", "restore.json");

function readPrivate(file: string): string {
  const stat = lstatSync(file);
  if (!stat.isFile() || (stat.mode & 0o077) !== 0)
    throw new HonchoError("database", "Honcho restore state is not private");
  return readFileSync(file, "utf8");
}

function selected(home: string) {
  const file = projectFile(home);
  if (!existsSync(file)) return null;
  const id = generation.safeParse(readPrivate(file).trim());
  if (!id.success) throw new HonchoError("database", "Invalid Honcho project selection");
  return id.data;
}

/** The original installation uses the root. A restore gets its own files and Compose volume. */
function project(home: string, id = selected(home)) {
  const base =
    home === defaultHome({})
      ? "novogent-honcho"
      : `novogent-honcho-${createHash("sha256").update(home).digest("hex").slice(0, 6)}`;
  const folder = join(home, "honcho", id ?? "");
  const files = { folder, compose: join(folder, "compose.yaml"), env: join(folder, "honcho.env") };
  return { files, name: id ? `${base}-${id}` : base };
}

type Project = ReturnType<typeof project>;

/** Where an installation keeps its active Honcho settings. */
export const honchoFiles = (home: string) => project(home).files;

/** Whether Novogent set Honcho up in this installation. */
export const honchoInstalled = (home: string): boolean => existsSync(honchoFiles(home).env);

/**
 * The Compose project: `novogent-honcho` for the default installation, with the same suffix as the
 * services for another one, so two installations on one machine never share containers.
 */
export const honchoProject = (home: string) => project(home).name;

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

function composeArgs({ files, name }: Project, args: readonly string[]): string[] {
  return [
    "compose",
    "--project-name",
    name,
    "--project-directory",
    files.folder,
    "--file",
    files.compose,
    "--env-file",
    files.env,
    ...args,
  ];
}

function compose(target: Project, args: readonly string[], timeoutMs: number): Promise<RunResult> {
  return run(dockerProgram() ?? "docker", composeArgs(target, args), {
    env: dockerEnv(),
    timeoutMs,
  });
}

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
  const ports = honchoPorts(serverPort);
  const api = kept.HONCHO_PORT ?? String(ports.api);
  const db = kept.HONCHO_DB_PORT ?? String(ports.db);
  // Somebody else may have taken a port since the last run, so only our own container excuses it.
  const running = await runningServices(project(home));
  if (
    (!running.includes("api") && !(await portFree(Number(api)))) ||
    (!running.includes("database") && !(await portFree(Number(db))))
  )
    throw new HonchoError("portsBusy", `Port ${api} or ${db} is taken`);
  const settings: Record<string, string> = {
    HONCHO_DB_PASSWORD: kept.HONCHO_DB_PASSWORD ?? randomBytes(24).toString("base64url"),
    HONCHO_JWT_SECRET: kept.HONCHO_JWT_SECRET ?? randomBytes(32).toString("base64url"),
    HONCHO_PORT: api,
    HONCHO_DB_PORT: db,
    // Fixed when the database is made; a model that makes larger vectors is asked for this size.
    HONCHO_EMBEDDING_DIMENSIONS: kept.HONCHO_EMBEDDING_DIMENSIONS ?? String(HONCHO_DIMENSIONS),
    ...(model
      ? { NOVOGENT_MODEL_ADDRESS: fromContainer(model.address), NOVOGENT_MODEL_KEY: model.key }
      : {
          ...(kept.NOVOGENT_MODEL_ADDRESS
            ? { NOVOGENT_MODEL_ADDRESS: kept.NOVOGENT_MODEL_ADDRESS }
            : {}),
          ...(kept.NOVOGENT_MODEL_KEY ? { NOVOGENT_MODEL_KEY: kept.NOVOGENT_MODEL_KEY } : {}),
        }),
  };
  writeFileSync(files.compose, honchoCompose(), { mode: 0o644 });
  writeEnvFile(files.env, settings, SETTINGS_HEADER);
  return settings;
}

/** Waits for the project's own Honcho to answer; the database is made on the first start. */
async function waitForHealth(target: Project, timeoutMs: number): Promise<boolean> {
  const check = ["exec", "-T", "api", "/app/.venv/bin/python", "-c", ownAnswer()];
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if ((await compose(target, check, 15_000)).ok) return true;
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
  const target = project(home);
  const pulled = await compose(target, ["pull", "--quiet"], 30 * 60_000);
  if (!pulled.ok) throw new HonchoError("download", "Could not download Honcho");
  if (!setup.model) return null;
  setup.step?.("start");
  const started = await compose(target, ["up", "--detach", "--remove-orphans"], 5 * 60_000);
  if (!started.ok) throw new HonchoError("start", "Could not start Honcho");
  setup.step?.("wait");
  const url = `http://127.0.0.1:${settings.HONCHO_PORT}`;
  if (!(await waitForHealth(target, 5 * 60_000)))
    throw new HonchoError("timeout", `Honcho did not answer on ${url}`);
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
  const listed = await compose(project(home), ["ps", "--status", "running", "--services"], 30_000);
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
    await compose(project(home), purge ? ["down", "--volumes"] : ["down"], 5 * 60_000);
  if (purge) rmSync(honchoFiles(home).folder, { recursive: true, force: true });
}

/** The database tool's connection to Honcho's database, over the socket inside its own container. */
function inDatabase(target: Project, tool: string, args: readonly string[]): string[] {
  const port = readEnvFile(target.files.env).HONCHO_DB_PORT ?? "5837";
  return composeArgs(target, [
    "exec",
    "-T",
    "database",
    tool,
    "-p",
    port,
    "-U",
    "honcho",
    "-d",
    "honcho",
    ...args,
  ]);
}

/**
 * What a dump of Honcho's database can take: the database's own size, whose indexes a dump leaves
 * out; 0 when it does not run, and then nothing is dumped, or does not say.
 */
export async function honchoBytes(home: string): Promise<number> {
  if ((await honchoRunning(home)) !== true) return 0;
  const size = await run(
    dockerProgram() ?? "docker",
    inDatabase(project(home), "psql", ["-tAc", "SELECT pg_database_size(current_database())"]),
    { timeoutMs: 30_000 },
  );
  return size.ok && /^\d+$/.test(size.stdout.trim()) ? Number(size.stdout.trim()) : 0;
}

/**
 * Writes Honcho's database to `file` in PostgreSQL's own format, read while Honcho runs. An aborted
 * `signal` ends the Docker client and the writing; Docker may let `pg_dump` run on in the container,
 * where it writes no file.
 */
export async function dumpHoncho(home: string, file: string, signal?: AbortSignal): Promise<void> {
  const dumped = await runStreaming(
    dockerProgram() ?? "docker",
    inDatabase(project(home), "pg_dump", ["--format=custom"]),
    { output: file },
    30 * 60_000,
    signal,
  );
  if (!dumped.ok) throw new HonchoError("database", "Could not export Honcho's database");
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

const portSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,4}$/)
  .refine((value) => Number(value) <= 65535);
const privateValue = z.string().regex(/^[A-Za-z0-9_-]+$/);
const settingsSchema = z.strictObject({
  HONCHO_PORT: portSchema,
  HONCHO_DB_PORT: portSchema,
  HONCHO_DB_PASSWORD: privateValue,
  HONCHO_JWT_SECRET: privateValue,
  HONCHO_EMBEDDING_DIMENSIONS: z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .optional(),
  NOVOGENT_MODEL_ADDRESS: z.string().optional(),
  NOVOGENT_MODEL_KEY: privateValue.optional(),
});

function restoreSettings({ settings, dump, serverPort }: HonchoRestore) {
  const { HONCHO_PORT: api, HONCHO_DB_PORT: db } = settings;
  if (
    ![api, db, String(serverPort)].every((value) => portSchema.safeParse(value).success) ||
    new Set([api, db, String(serverPort)]).size !== 3
  )
    throw new HonchoError("portsBusy", "Honcho needs two distinct ports beside the server");
  const parsed = settingsSchema.safeParse(settings);
  if (!parsed.success) throw new HonchoError("database", "Invalid Honcho settings");
  const stat = lstatSync(dump, { throwIfNoEntry: false });
  if (!stat?.isFile() || !stat.size)
    throw new HonchoError("database", "Missing Honcho database dump");
  // Only the local model route may receive the restored key.
  return {
    ...parsed.data,
    NOVOGENT_MODEL_ADDRESS: fromContainer(`http://127.0.0.1:${serverPort}/memory-model/v1`),
  };
}

const services = z.array(z.enum(["api", "database", "deriver"]));
const journalSchema = z.strictObject({
  previous: generation.nullable(),
  next: generation,
  running: services,
  phase: z.enum(["staging", "stopping", "importing", "ready"]),
});
type Journal = z.infer<typeof journalSchema>;

function record(home: string, journal: Journal) {
  writeAtomic(journalFile(home), JSON.stringify(journal), 0o600);
}

async function runningServices(target: Project) {
  if (!existsSync(target.files.env)) return [];
  const result = await compose(target, ["ps", "--status", "running", "--services"], 30_000);
  const names = services.safeParse(result.stdout.trim().split(/\s+/).filter(Boolean));
  if (!result.ok || !names.success)
    throw new HonchoError("start", "Could not check the current Honcho services");
  return names.data;
}

async function finishRestore(home: string, decision: "commit" | "rollback", expected?: string) {
  const file = journalFile(home);
  if (!existsSync(file)) return;
  let journal: Journal;
  try {
    journal = journalSchema.parse(JSON.parse(readPrivate(file)));
  } catch {
    throw new HonchoError("database", "Invalid Honcho restore journal");
  }
  const { previous, next, running, phase } = journal;
  const active = selected(home);
  if (
    (expected && expected !== next) ||
    previous === next ||
    (active !== previous && !(decision === "commit" && active === next))
  )
    throw new HonchoError("database", "Honcho project changed during restore");
  const candidate = project(home, next);
  const folder = lstatSync(candidate.files.folder, { throwIfNoEntry: false });
  if ((folder && !folder.isDirectory()) || (!folder && phase !== "staging"))
    throw new HonchoError("database", "Invalid Honcho restore folder");
  if (decision === "commit") {
    if (
      phase !== "ready" ||
      !existsSync(candidate.files.env) ||
      !existsSync(candidate.files.compose)
    )
      throw new HonchoError("database", "Honcho restore is incomplete");
    // The previous project's settings, stopped containers and volume remain a recovery point.
    writeAtomic(projectFile(home), next, 0o600);
  } else {
    if (phase !== "staging") {
      await requireDocker();
      if (phase !== "stopping") {
        const removed = await compose(candidate, ["down", "--volumes"], 5 * 60_000);
        if (!removed.ok)
          throw new HonchoError("start", "Could not remove the failed Honcho project");
        record(home, { ...journal, phase: "stopping" });
      }
      if (running.length) {
        const prior = project(home, previous);
        const resumed = await compose(prior, ["start", ...running], 5 * 60_000);
        if (!resumed.ok)
          throw new HonchoError("start", "Could not restart the previous Honcho project");
        if (running.includes("api") && !(await waitForHealth(prior, 5 * 60_000)))
          throw new HonchoError("timeout", "The previous Honcho did not answer");
      }
      record(home, { ...journal, phase: "staging" });
    }
    rmSync(candidate.files.folder, { recursive: true, force: true });
  }
  rmSync(file, { force: true });
}

/** Repeat the company restore's durable decision after a crash. */
export async function recoverHonchoRestore(
  home: string,
  decision: "commit" | "rollback",
): Promise<void> {
  await finishRestore(home, decision);
}

/** Restore into a fresh project. Only a healthy candidate can become the installation's Honcho. */
export async function prepareHonchoRestore(home: string, restore: HonchoRestore) {
  const settings = restoreSettings(restore);
  await requireDocker();
  const root = join(home, "honcho");
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (!lstatSync(root).isDirectory() || existsSync(journalFile(home)))
    throw new HonchoError("database", "Honcho cannot start another restore");
  chmodSync(root, 0o700);
  const previous = selected(home);
  const prior = project(home, previous);
  const next = randomBytes(16).toString("hex");
  const candidate = project(home, next);
  const { files } = candidate;
  mkdirSync(files.folder, { mode: 0o700 });
  const journal: Journal = { previous, next, running: [], phase: "staging" };
  record(home, journal);
  const rollback = () => finishRestore(home, "rollback", next);
  try {
    writeFileSync(files.compose, honchoCompose(), { mode: 0o644 });
    writeEnvFile(files.env, settings, SETTINGS_HEADER);
    restore.step?.("download");
    const pulled = await compose(candidate, ["pull", "--quiet"], 30 * 60_000);
    if (!pulled.ok) throw new HonchoError("download", "Could not download Honcho");
    restore.step?.("start");
    journal.running = await runningServices(prior);
    journal.phase = "stopping";
    record(home, journal);
    if (journal.running.length) {
      const stopped = await compose(prior, ["stop", ...journal.running], 5 * 60_000);
      if (!stopped.ok) throw new HonchoError("start", "Could not stop the previous Honcho project");
    }
    if (
      !(await portFree(Number(settings.HONCHO_PORT))) ||
      !(await portFree(Number(settings.HONCHO_DB_PORT)))
    )
      throw new HonchoError("portsBusy", "A Honcho port is taken");
    journal.phase = "importing";
    record(home, journal);
    const database = await compose(candidate, ["up", "--detach", "--wait", "database"], 5 * 60_000);
    if (!database.ok) throw new HonchoError("start", "Could not start the new Honcho database");
    const filled = await runStreaming(
      dockerProgram() ?? "docker",
      inDatabase(candidate, "pg_restore", ["--no-owner", "--exit-on-error"]),
      { input: restore.dump },
      30 * 60_000,
    );
    if (!filled.ok) throw new HonchoError("database", "Could not restore the Honcho database");
    const started = await compose(candidate, ["up", "--detach", "--wait"], 5 * 60_000);
    if (!started.ok) throw new HonchoError("start", "Could not start the new Honcho project");
    restore.step?.("wait");
    const url = `http://127.0.0.1:${settings.HONCHO_PORT}`;
    if (!(await waitForHealth(candidate, 5 * 60_000)))
      throw new HonchoError("timeout", "The new Honcho did not answer");
    record(home, { ...journal, phase: "ready" });
    return { url, commit: () => finishRestore(home, "commit", next), rollback };
  } catch (error) {
    await rollback();
    if (error instanceof HonchoError) throw error;
    throw new HonchoError("database", "Could not prepare the new Honcho project");
  }
}

/** The address of the Honcho Novogent set up here, for a status line; null when there is none. */
export function honchoAddress(home: string): string | null {
  if (!honchoInstalled(home)) return null;
  const port = readEnvFile(honchoFiles(home).env).HONCHO_PORT;
  return port ? `http://127.0.0.1:${port}` : null;
}
