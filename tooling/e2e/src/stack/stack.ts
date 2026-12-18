import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { devHermesHome, devHermesLocks, devWorkspace, repository } from "../paths.ts";
import { scratchInstallation } from "./installation.ts";
import {
  freePort,
  killNow,
  type StartedProcess,
  startProcess,
  stopProcess,
  waitForHttp,
} from "./processes.ts";

/** `dev` serves the web app from the Vite dev server; `preview` builds it and serves the build. */
export type WebMode = "dev" | "preview";

export interface StackUrls {
  readonly web: string;
  readonly server: string;
  /** The run's owner code, which the first account's sign-up carries, as on an installed server. */
  readonly ownerCode: string;
}

export interface Stack extends StackUrls {
  /**
   * Whether the fake model was already listening or the harness started it; either way it stays
   * up after the run, one the harness started until it has had no call for half an hour.
   */
  readonly fakeModel: "reused" | "started";
  stop(): Promise<void>;
}

export interface StackOptions {
  readonly webMode: WebMode;
  readonly logDir: string;
  /** Where `preview` mode writes the web build; never `apps/web/dist`. */
  readonly buildDir: string;
}

/** The provider `pnpm dev:setup-hermes` writes; anything else could be a paid model. */
const FAKE_PROVIDER = "novogent-fake";
const FAKE_MODEL_ID = "novogent-fake-1";
const FAKE_MODEL_SCRIPT = resolve(repository, "scripts/dev/fake-model.mjs");
/**
 * How long a fake model the harness started waits for a call before it exits. It outlives the run
 * because the development gateway does: a model list the gateway fails to fetch while nothing
 * listens stays cached for five minutes without prices, and every turn then costs nothing.
 */
const FAKE_MODEL_IDLE_S = 1800;
const DEV_BOTS = ["ada", "bora"] as const;

const bin = (packageDir: string, name: string) =>
  resolve(repository, packageDir, "node_modules/.bin", name);

/**
 * The fake model port the development Hermes is configured for. Refuses a
 * missing home, one inside the production `~/.hermes`, and a home or Bot whose
 * model is not the local fake model, so a run never makes a paid model call.
 */
export function requireDevHermes(): number {
  const configs = [
    join(devHermesHome, "config.yaml"),
    ...DEV_BOTS.map((bot) => join(devHermesHome, "profiles", bot, "config.yaml")),
  ];
  if (!configs.every((file) => existsSync(file)))
    throw new Error(
      `The development Hermes home ${devHermesHome} is missing or lacks the Bots ${DEV_BOTS.join(" and ")}. Run \`pnpm dev:setup-hermes\` once, then rerun.`,
    );
  const real = realpathSync(devHermesHome);
  const productionPath = resolve(homedir(), ".hermes");
  const production = existsSync(productionPath) ? realpathSync(productionPath) : productionPath;
  if (real === production || real.startsWith(`${production}${sep}`))
    throw new Error(`${devHermesHome} resolves into ${production}, a production Hermes home.`);
  const ports = new Set(configs.map((file) => fakeModelPort(readFileSync(file, "utf8"), file)));
  if (ports.size !== 1)
    throw new Error(
      `The development Hermes configs name different fake model ports (${[...ports].join(", ")}); rerun \`pnpm dev:setup-hermes\`.`,
    );
  return [...ports][0]!;
}

/** Reads `model.provider` and that provider's `api` from a Hermes config.yaml without a YAML parser. */
function fakeModelPort(text: string, file: string): number {
  const provider = /^model:[ \t]*\n(?:[ \t]+.*\n)*?[ \t]+provider:[ \t]*(\S+)/m.exec(text)?.[1];
  const api = new RegExp(
    `^[ \\t]+${FAKE_PROVIDER}:[ \\t]*\\n(?:[ \\t]{3,}.*\\n)*?[ \\t]+api:[ \\t]*(\\S+)`,
    "m",
  ).exec(text)?.[1];
  const url = api && URL.canParse(api) ? new URL(api) : undefined;
  if (provider !== FAKE_PROVIDER || !url || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    const uses =
      provider === FAKE_PROVIDER
        ? `${FAKE_PROVIDER} at ${api ?? "(no api)"}`
        : (provider ?? "(none)");
    // `pnpm dev:setup-hermes` writes the model only into a new home, so it cannot undo a model chosen later.
    throw new Error(
      `${file} uses model provider ${uses}, not the local fake model; the harness never runs Bots on a real model. Set it back with \`hermes [-p <bot>] config set model.provider ${FAKE_PROVIDER}\` and \`model.default ${FAKE_MODEL_ID}\` (unset the \`model.base_url\` and \`model.api_mode\` the other provider added), with HERMES_HOME at the development home, or remove that home and run \`pnpm dev:setup-hermes\`.`,
    );
  }
  return Number(url.port || 80);
}

/**
 * The real path of the development workspace, refused when it lies inside a git repository: Hermes
 * gives a Bot the nearest repository above its working directory as its project, and inside this
 * checkout that is Novogent's own source, which a company's working folder never is.
 */
function requireOutsideWorkspace(): string {
  if (!existsSync(devWorkspace))
    throw new Error(`${devWorkspace} is missing. Run \`pnpm dev:setup-hermes\`, then rerun.`);
  const real = realpathSync(devWorkspace);
  for (let at = real; ; at = dirname(at)) {
    if (existsSync(join(at, ".git")))
      throw new Error(
        `The development workspace ${real} is inside the git repository ${at}, so Hermes would give every Bot that repository as its project. Run \`pnpm dev:setup-hermes\`, which moves it outside and links ${devWorkspace} to it.`,
      );
    if (dirname(at) === at) return real;
  }
}

/** What answers on the fake model's port: nothing, something else, or the fake model. */
async function fakeModelAt(
  port: number,
): Promise<undefined | false | { source: unknown; idleExit: boolean }> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/v1/models`, {
      signal: AbortSignal.timeout(3_000),
    });
    const body: unknown = await response.json().catch(() => null);
    if (typeof body !== "object" || body === null) return false;
    const data = "data" in body && Array.isArray(body.data) ? body.data : [];
    const fake = data.some(
      (model: unknown) =>
        typeof model === "object" && model !== null && "id" in model && model.id === FAKE_MODEL_ID,
    );
    if (!fake) return false;
    const own = "novogent" in body && typeof body.novogent === "object" ? body.novogent : null;
    return {
      source: own && "source" in own ? own.source : null,
      idleExit: Boolean(own && "idleExit" in own && own.idleExit === true),
    };
  } catch {
    return undefined;
  }
}

/** The first 16 hex digits of SHA-256 of the fake model's script, as the running copy reports it. */
const fakeModelSource = () =>
  createHash("sha256").update(readFileSync(FAKE_MODEL_SCRIPT)).digest("hex").slice(0, 16);

/** Runs a one-shot command of the stack to completion, failing with its log on a non-zero exit. */
async function runToCompletion(options: Parameters<typeof startProcess>[0]): Promise<void> {
  const started = startProcess(options);
  const outcome = await started.exited;
  if (outcome !== "exit code 0")
    throw new Error(`${options.name} failed (${outcome}); see ${started.log}`);
}

/**
 * Starts the isolated smoke stack: the fake model (reused when already
 * listening on the port the development Hermes needs), the server on a free
 * port with a temporary SQLite database and the development Hermes, and the
 * web app on a free port pointed at that server. It stops the server and the
 * web app; the fake model stays up (`FAKE_MODEL_IDLE_S`).
 */
export async function startStack(options: StackOptions): Promise<Stack> {
  const modelPort = requireDevHermes();
  const workspace = requireOutsideWorkspace();
  mkdirSync(devHermesLocks, { recursive: true, mode: 0o700 });
  const started: StartedProcess[] = [];
  const temp = mkdtempSync(join(tmpdir(), "novogent-smoke-"));
  const onExit = () => killNow(started);
  process.once("exit", onExit);

  const stop = async () => {
    process.removeListener("exit", onExit);
    for (const each of [...started].reverse()) await stopProcess(each);
    rmSync(temp, { recursive: true, force: true });
  };

  try {
    const base: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "development" };
    // Only the server gets a Hermes home, and only the development one.
    delete base.HERMES_HOME;

    let fakeModel: Stack["fakeModel"] = "reused";
    let running = await fakeModelAt(modelPort);
    if (running === false)
      throw new Error(
        `127.0.0.1:${modelPort} answers, but not as the fake model; the development Hermes sends its turns there. Free the port or rerun \`pnpm dev:setup-hermes\`.`,
      );
    if (running && running.source !== fakeModelSource()) {
      if (!running.idleExit)
        throw new Error(
          `The fake model on 127.0.0.1:${modelPort} runs older code than scripts/dev/fake-model.mjs; restart \`pnpm dev:fake-model\`.`,
        );
      // A copy an earlier run left running: replace it with the current script.
      await fetch(`http://127.0.0.1:${modelPort}/quit`, {
        method: "POST",
        signal: AbortSignal.timeout(3_000),
      }).catch(() => undefined);
      const deadline = Date.now() + 10_000;
      while ((running = await fakeModelAt(modelPort)) !== undefined && Date.now() < deadline)
        await new Promise((wake) => setTimeout(wake, 100));
      if (running !== undefined)
        throw new Error(`The fake model on 127.0.0.1:${modelPort} did not stop when asked.`);
    }
    if (running === undefined) {
      fakeModel = "started";
      const model = startProcess({
        name: "fake-model",
        command: process.execPath,
        args: [FAKE_MODEL_SCRIPT, String(modelPort), "--idle-exit", String(FAKE_MODEL_IDLE_S)],
        cwd: repository,
        env: base,
        logDir: options.logDir,
        outlive: true,
      });
      await waitForHttp(
        `http://127.0.0.1:${modelPort}/v1/models`,
        model,
        async () => Boolean(await fakeModelAt(modelPort)),
        15_000,
      );
    }

    const databaseUrl = `file:${join(temp, "novogent.db")}`;
    await runToCompletion({
      name: "db-push",
      command: bin("packages/db", "drizzle-kit"),
      args: ["push", "--force"],
      cwd: resolve(repository, "packages/db"),
      env: { ...base, DATABASE_URL: databaseUrl },
      logDir: options.logDir,
    });

    const serverPort = await freePort();
    const ownerCode = randomBytes(10).toString("hex");
    let webPort = await freePort();
    while (webPort === serverPort) webPort = await freePort();
    const server = `http://localhost:${serverPort}`;
    const web = `http://localhost:${webPort}`;

    const serverProcess = startProcess({
      name: "server",
      command: bin("apps/server", "tsx"),
      args: ["src/index.ts"],
      cwd: resolve(repository, "apps/server"),
      env: {
        ...base,
        PORT: String(serverPort),
        DATABASE_URL: databaseUrl,
        // Per run and never written down: sessions die with the stack.
        BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
        NOVOGENT_OWNER_CODE: ownerCode,
        BETTER_AUTH_URL: server,
        CORS_ORIGIN: web,
        HERMES_HOME: devHermesHome,
        HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
        NOVOGENT_WORKSPACE: workspace,
        NOVOGENT_HOME: scratchInstallation(join(temp, "installation"), serverPort),
        NOVOGENT_TAKE_CHANNEL: "true",
      },
      logDir: options.logDir,
    });
    started.push(serverProcess);
    await waitForHttp(
      `${server}/`,
      serverProcess,
      async (response) => response.ok && (await response.text()) === "OK",
    );

    const webEnv = { ...base, VITE_SERVER_URL: server };
    const vite = bin("apps/web", "vite");
    const webDir = resolve(repository, "apps/web");
    const viteConfig = ["--config", fileURLToPath(new URL("./vite.config.mjs", import.meta.url))];
    if (options.webMode === "preview")
      await runToCompletion({
        name: "web-build",
        // A build is a heavy check (AGENTS.md "One heavy check at a time").
        command: bin("tooling/e2e", "heavy-lock"),
        args: [vite, "build", ...viteConfig, "--outDir", options.buildDir, "--emptyOutDir"],
        cwd: webDir,
        env: webEnv,
        logDir: options.logDir,
      });
    const webProcess = startProcess({
      name: "web",
      command: vite,
      args:
        options.webMode === "preview"
          ? [
              "preview",
              ...viteConfig,
              "--outDir",
              options.buildDir,
              "--port",
              String(webPort),
              "--strictPort",
            ]
          : // A warm dependency cache is never rescanned, so a new import of an installed
            // package is found mid-run and reloads the page; each run scans from cold.
            ["dev", ...viteConfig, "--force", "--port", String(webPort), "--strictPort"],
      cwd: webDir,
      env: webEnv,
      logDir: options.logDir,
    });
    started.push(webProcess);
    await waitForHttp(
      `${web}/`,
      webProcess,
      async (response) => response.ok && (await response.text()).includes('id="app"'),
    );

    return { web, server, ownerCode, fakeModel, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
