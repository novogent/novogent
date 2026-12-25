import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  developmentHome,
  fakeModelAt,
  fakeModelScript,
  fakeModelSource,
} from "@novogent/scripts/src/dev-hermes.mjs";
import { devHermesHome, devHermesLocks, devHermesVariant, repository } from "../paths.ts";
import { hookPort } from "../workspaces.ts";
import { restoreMemory } from "./bots.ts";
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
  readonly workspace: string;
  /**
   * Whether the fake model was already listening or the harness started it; either way it stays
   * up after the run, one the harness started until it has had no call for half an hour.
   */
  readonly fakeModel: "reused" | "started";
  restartServer(): Promise<void>;
  stop(): Promise<void>;
}

export interface StackOptions {
  readonly webMode: WebMode;
  readonly logDir: string;
  /** Where `preview` mode writes the web build; never `apps/web/dist`. */
  readonly buildDir: string;
  /** Another address the server answers at. */
  readonly alsoAt?: string;
}

/**
 * How long a fake model the harness started waits for a call before it exits. It outlives the run
 * because the development gateway does: a model list the gateway fails to fetch while nothing
 * listens stays cached for five minutes without prices, and every turn then costs nothing.
 */
const FAKE_MODEL_IDLE_S = 1800;

const bin = (packageDir: string, name: string) =>
  resolve(repository, packageDir, "node_modules/.bin", name);

export function requireDevHermes(): number {
  return developmentHome(devHermesVariant).port;
}

/** A running web app does not prove that the plugin answers to this test server. */
export function requireBotChannel(stack: StackUrls): void {
  const path = join(devHermesHome, "novogent", "server.json");
  try {
    if (realpathSync(path) === path) {
      const channel: unknown = JSON.parse(readFileSync(path, "utf8"));
      if (
        channel &&
        typeof channel === "object" &&
        "url" in channel &&
        channel.url === stack.server.replace("localhost", "127.0.0.1")
      )
        return;
    }
  } catch {
    // Never print the contents of the channel file, even on a parse error.
  }
  throw new Error("The smoke server does not hold the development Bot channel");
}

/** Runs a one-shot command of the stack to completion, failing with its log on a non-zero exit. */
async function runToCompletion(options: Parameters<typeof startProcess>[0]): Promise<void> {
  const started = startProcess(options);
  const outcome = await started.exited;
  if (outcome !== "exit code 0")
    throw new Error(`${options.name} failed (${outcome}); see ${started.log}`);
}

/** Has the current fake model answer on `modelPort`, as a development home's turns need. */
export async function ensureFakeModel(
  modelPort: number,
  logDir: string,
): Promise<Stack["fakeModel"]> {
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
      args: [fakeModelScript, String(modelPort), "--idle-exit", String(FAKE_MODEL_IDLE_S)],
      cwd: repository,
      env: { ...process.env, NODE_ENV: "development", HERMES_HOME: undefined },
      logDir,
      outlive: true,
    });
    await waitForHttp(
      `http://127.0.0.1:${modelPort}/v1/models`,
      model,
      async () => Boolean(await fakeModelAt(modelPort)),
      15_000,
    );
  }
  return fakeModel;
}

/**
 * Starts the isolated smoke stack: the fake model (reused when already
 * listening on the port the development Hermes needs), the server on a free
 * port with a temporary SQLite database and the development Hermes, and the
 * web app on a free port pointed at that server. It stops the server and the
 * web app; the fake model stays up (`FAKE_MODEL_IDLE_S`).
 */
export async function startStack(options: StackOptions): Promise<Stack> {
  const { port: modelPort } = developmentHome(devHermesVariant);
  mkdirSync(devHermesLocks, { recursive: true, mode: 0o700 });
  const started: StartedProcess[] = [];
  const temp = mkdtempSync(join(tmpdir(), "novogent-smoke-"));
  const onExit = () => killNow(started);
  process.once("exit", onExit);

  const stop = async () => {
    process.removeListener("exit", onExit);
    for (const each of [...started].reverse()) await stopProcess(each);
    rmSync(temp, { recursive: true, force: true });
    await restoreMemory();
  };

  try {
    // A restore covers the entire working folder. Keep other projects out of its snapshots.
    const workspace = join(realpathSync(temp), "installation", "workspace");
    for (let at = dirname(workspace); ; at = dirname(at)) {
      if (existsSync(join(at, ".git"))) throw new Error("Smoke workspace is inside a repository");
      if (at === dirname(at)) break;
    }
    mkdirSync(workspace, { recursive: true, mode: 0o700 });
    const base: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "development" };
    // Only the server gets a Hermes home, and only the development one.
    delete base.HERMES_HOME;

    const fakeModel = await ensureFakeModel(modelPort, options.logDir);

    // A run that was killed left them as they were.
    await restoreMemory();
    const databaseUrl = `file:${join(temp, "novogent.db")}`;
    await runToCompletion({
      name: "db-push",
      command: bin("packages/db", "drizzle-kit"),
      args: ["push", "--force"],
      cwd: resolve(repository, "packages/db"),
      env: { ...base, DATABASE_URL: databaseUrl },
      logDir: options.logDir,
    });

    // The gateway outlives a run, and would go on with the plugin it loaded when it started.
    await runToCompletion({
      name: "plugin-reload",
      command: bin("packages/hermes", "tsx"),
      args: ["scripts/reload-plugins.ts", devHermesVariant],
      cwd: resolve(repository, "packages/hermes"),
      env: base,
      logDir: options.logDir,
    });

    const serverPort = await freePort();
    const ownerCode = randomBytes(10).toString("hex");
    let webPort = await freePort();
    while (webPort === serverPort) webPort = await freePort();
    const server = `http://localhost:${serverPort}`;
    const web = `http://localhost:${webPort}`;

    const serverOptions = {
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
        ...(options.alsoAt ? { TRUSTED_ORIGINS: options.alsoAt } : {}),
        HERMES_HOME: devHermesHome,
        HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
        NOVOGENT_WORKSPACE: workspace,
        ...hookPort(devHermesVariant),
        NOVOGENT_HOME: scratchInstallation(join(temp, "installation"), serverPort),
        NOVOGENT_TAKE_CHANNEL: "true",
      },
      logDir: options.logDir,
    };
    const serve = async () => {
      const current = startProcess(serverOptions);
      started.push(current);
      await waitForHttp(
        `${server}/`,
        current,
        async (response) => response.ok && (await response.text()) === "OK",
      );
      return current;
    };
    let serverProcess = await serve();
    const restartServer = async () => {
      await stopProcess(serverProcess);
      started.splice(started.indexOf(serverProcess), 1);
      serverProcess = await serve();
    };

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

    return { web, server, ownerCode, workspace, fakeModel, restartServer, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
