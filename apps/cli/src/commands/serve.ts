import { recoverInstalledRestore } from "@novogent/installer/backup";
import {
  containerData,
  DATA_LOST_WARNING,
  holdInstallation,
  requireCompanyData,
  START_NEW,
} from "@novogent/installer/company-data";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

import { hermesRoot } from "@novogent/hermes/install";

import {
  abandonServer,
  announceServer,
  DEFAULT_PORT,
  ensureOwnerCode,
  hookPortFor,
  ensureSecret,
  installPlugin,
  layoutOf,
  packageParts,
  readEnvFile,
  readState,
  securePrivate,
  trustedOrigins,
  type Layout,
} from "@novogent/installer";

import { packageRoot } from "../terminal";

/**
 * The server's environment from the installation: the process's own variables first, then
 * `novogent.env`, then the installation's record, then defaults from the home folder and the
 * package. Docker and Coolify set only `NOVOGENT_URL` (and may set the rest); an installed service
 * sets nothing but `--home`. `PATH` is the exception: a service manager always gives one, so the
 * installer's (Hermes's Node first) wins. The record keeps a server whose `novogent.env` lost its
 * Hermes lines on the installation's own Hermes home instead of the person's default one.
 */
export function serverEnvironment(
  layout: Layout,
  pkg: ReturnType<typeof packageParts>,
  base: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  const saved = readEnvFile(layout.env);
  const env: NodeJS.ProcessEnv = { ...saved, ...base };
  if (saved.PATH) env.PATH = saved.PATH;
  const state = readState(layout);
  if (state) {
    env.HERMES_BIN ||= state.hermes.bin;
    env.HERMES_AGENT_DIR ||= state.hermes.agentDir;
    if (state.hermes.home) env.HERMES_HOME ||= state.hermes.home;
    if (state.hermes.lockDir) env.HERMES_GATEWAY_LOCK_DIR ||= state.hermes.lockDir;
    env.NOVOGENT_WORKSPACE ||= state.workspace;
  }
  const port = Number(env.PORT || DEFAULT_PORT);
  const url = (env.NOVOGENT_URL || `http://localhost:${port}`).replace(/\/$/, "");
  env.NODE_ENV ||= "production";
  env.PORT = String(port);
  env.NOVOGENT_HOOK_PORT ||= String(hookPortFor(port));
  env.DATABASE_URL ||= `file:${layout.database}`;
  env.BETTER_AUTH_URL ||= url;
  env.CORS_ORIGIN ||= url;
  env.TRUSTED_ORIGINS = trustedOrigins(env.TRUSTED_ORIGINS, env.CORS_ORIGIN, port);
  env.NOVOGENT_WEB_DIR ||= pkg.web;
  if (existsSync(pkg.phone)) env.NOVOGENT_PHONE_DIR ||= pkg.phone;
  env.NOVOGENT_MIGRATIONS_DIR ||= pkg.migrations;
  env.NOVOGENT_TEMPLATES_DIR ||= pkg.templates;
  env.NOVOGENT_WORKSPACE ||= join(layout.home, "workspace");
  env.NOVOGENT_HOME = layout.home;
  return env;
}

/**
 * Refuses an installation folder inside the Hermes home's `novogent` folder: the server and the
 * plugin keep the company's files there, and every Bot can read them, so the database and the
 * secret must live elsewhere.
 */
export function assertOwnHome(home: string, hermesHome: string | undefined): void {
  const company = join(hermesRoot({ home: hermesHome || undefined }), "novogent");
  const inside = relative(company, home);
  if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside)))
    throw new Error(
      `${home} is inside ${company}, the company folder Bots read; give NOVOGENT_HOME a folder of its own`,
    );
}

/**
 * The plugin path Hermes keeps linked: through `current` for a versioned install, so an update
 * reaches Hermes without a new link; the package's own folder otherwise (a container image).
 */
function pluginSource(layout: Layout, root: string): string {
  return root.startsWith(layout.versions)
    ? join(layout.current, "hermes-plugin")
    : join(root, "hermes-plugin");
}

/**
 * Links and turns on Novogent's plugin in the company's Hermes once per Hermes home: the marker
 * keeps a restart from running `hermes plugins enable` again.
 */
async function ensurePlugin(layout: Layout, env: NodeJS.ProcessEnv, source: string) {
  const home = env.HERMES_HOME || null;
  const root = hermesRoot({ home: home ?? undefined });
  const marker = join(layout.home, "plugin-enabled");
  const done =
    existsSync(marker) && readFileSync(marker, "utf8").trim() === `${root}\n${source}`.trim();
  const linkPresent = existsSync(join(root, "plugins", "novogent"));
  if (done && linkPresent) return;
  const result = await installPlugin(
    {
      mode: "existing",
      bin: env.HERMES_BIN || "hermes",
      agentDir: env.HERMES_AGENT_DIR || "",
      home,
      lockDir: env.HERMES_GATEWAY_LOCK_DIR || null,
      version: null,
    },
    source,
  );
  if (result === "linked") writeFileSync(marker, `${root}\n${source}\n`);
  else
    console.log(
      `[novogent] ${join(root, "plugins", "novogent")} is a folder of its own; left as it is`,
    );
}

function redirectOutput(file: string) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const stream = createWriteStream(file, { flags: "a", mode: 0o600 });
  const write = ((chunk: string | Uint8Array, ...rest: unknown[]) =>
    stream.write(chunk, ...(rest as []))) as typeof process.stdout.write;
  process.stdout.write = write;
  process.stderr.write = write;
}

const say = (line: string) => console.error(`[novogent] ${line}`);

/** `novogent serve`: runs the server of the installation at `home` in this process. */
export async function serve(options: { home: string; log?: string }): Promise<void> {
  if (options.log) redirectOutput(options.log);
  const layout = layoutOf(options.home);
  // First of all: a second server would close the running one's remote access below.
  await holdInstallation(layout.home, say);
  // While the port is not ours, nothing may send the company's visitors to it: before the start,
  // where a server that was killed left the ways open, and after one that failed.
  const closeRemote = () =>
    abandonServer(layout).catch((problem: Error) =>
      say(`Remote access did not close: ${problem.message}`),
    );
  // A service manager's own PATH may not reach `tailscale`; the server takes this one too.
  process.env.PATH = readEnvFile(layout.env).PATH || process.env.PATH;
  await closeRemote();
  try {
    await startServer(layout);
  } catch (error) {
    await closeRemote();
    throw error;
  }
  // The server made its database just now; the folder kept it closed until here.
  securePrivate(layout);
  await announceServer(layout, Number(process.env.PORT), say);
}

async function startServer(layout: Layout): Promise<void> {
  await recoverInstalledRestore(layout.home);
  const root = packageRoot();
  const pkg = packageParts(root);
  const env = serverEnvironment(layout, pkg, process.env);
  assertOwnHome(layout.home, env.HERMES_HOME);
  // Before a secret or a database is made, which would look like a company's.
  for (const line of requireCompanyData({
    home: layout.home,
    url: env.DATABASE_URL ?? "",
    hermesRoot: hermesRoot({ home: env.HERMES_HOME || undefined }),
    startNew: env[START_NEW],
  }))
    say(line);
  if (containerData(layout.home) === "lost") say(DATA_LOST_WARNING);
  // Before the server opens its files, so an installation made open is closed at its next start.
  securePrivate(layout);
  env.BETTER_AUTH_SECRET ||= ensureSecret(layout.secret);
  if (!env.NOVOGENT_OWNER_CODE) {
    const made = !existsSync(layout.ownerCode);
    env.NOVOGENT_OWNER_CODE = ensureOwnerCode(layout.ownerCode);
    // The code itself stays out of the log; a container's operator reads it from the volume.
    if (made)
      console.log(`[novogent] The first account needs the owner code in ${layout.ownerCode}`);
  }
  mkdirSync(env.NOVOGENT_WORKSPACE as string, { recursive: true, mode: 0o700 });
  Object.assign(process.env, env);

  try {
    await ensurePlugin(layout, env, pluginSource(layout, root));
  } catch (error) {
    // The server still runs: Bots work without the plugin's company tools until it is fixed.
    say(`Novogent's Hermes plugin could not be turned on: ${(error as Error).message}`);
  }

  // varlock reads the server's schema from the working directory when the server loads.
  process.chdir(pkg.server);
  await import(pathToFileURL(pkg.serverEntry).href);
}
