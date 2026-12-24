#!/usr/bin/env node
// Creates a development Hermes home in .dev/hermes with two test Bots (ada, bora) that use the
// fake model server (scripts/dev/fake-model.mjs). It never touches the user's own Hermes home.
// `--company <name>` creates another company's home instead, in .dev/companies/<name>, with its
// own lock directory and working folder (scripts/dev/company.mjs runs that company).
// `--no-test-bots` leaves ada and bora out, for a company a template staffs with its own Bots.
// Usage: node scripts/dev/setup-hermes.mjs [--company <name> | --second] [--no-test-bots]
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { developmentPaths, inspectDevelopmentHome } from "@novogent/scripts/src/dev-hermes.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const company = companyName();
const second = process.argv.includes("--second");
const port = Number(process.env.FAKE_MODEL_PORT ?? 5734);
const bots = process.argv.includes("--no-test-bots") ? [] : ["ada", "bora"];
if (second && (company || !bots.length || port !== 5734))
  throw new Error("--second needs the dedicated development root, both test Bots and port 5734");
const { home, workspace, outside, locks } = second
  ? inspectDevelopmentHome(root, "second", { creating: true })
  : developmentPaths(root, "primary", company);
if (second && inspectDevelopmentHome(root, "primary").port !== port)
  throw new Error("The primary development home must use port 5734");
mkdirSync(home, { recursive: true });
linkWorkspace();
mkdirSync(locks, { recursive: true, mode: 0o700 });

const config = join(home, "config.yaml");
if (!existsSync(config)) {
  writeFileSync(
    config,
    [
      "model:",
      "  provider: novogent-fake",
      "  default: novogent-fake-1",
      "providers:",
      "  novogent-fake:",
      `    api: http://127.0.0.1:${port}/v1`,
      "    api_key: fake-key",
      "    model: novogent-fake-1",
      "",
    ].join("\n"),
  );
}

const env = { ...process.env, HERMES_HOME: home, HERMES_GATEWAY_LOCK_DIR: locks };
// Hermes checks the pnpm it fetches for a new home with `pnpm --version` in the caller's folder, and
// in this checkout pnpm refuses to run against the repository's pinned packageManager.
const hermes = (...args) =>
  execFileSync("hermes", args, {
    cwd: realpathSync(workspace),
    env,
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
  });

hermes("profile", "list");
for (const bot of bots) {
  if (existsSync(join(home, "profiles", bot))) continue;
  // --no-alias: never write wrapper scripts to the user's PATH.
  hermes("profile", "create", bot, "--clone", "--no-alias", "--description", `Dev test bot ${bot}`);
}

// An existing home keeps its config, so a changed fake-model port is written into every place the
// home stores the provider address: its config, each profile's cloned config and the credential pool.
const fakeApi = `http://127.0.0.1:${port}/v1`;
const fakeApiPattern = /http:\/\/127\.0\.0\.1:\d+\/v1/g;
const profilesDir = join(home, "profiles");
const configs = [
  config,
  ...(existsSync(profilesDir) ? readdirSync(profilesDir) : []).map((profile) =>
    join(profilesDir, profile, "config.yaml"),
  ),
].filter((file) => existsSync(file));
for (const file of configs) {
  const text = readFileSync(file, "utf8");
  const addressed = text.replace(/^(\s+api: )http:\/\/127\.0\.0\.1:\d+\/v1$/m, `$1${fakeApi}`);
  // Hermes lets a helper send off its own only from depth 2, which the chat draws as a tree.
  const next = /^delegation:/m.test(addressed)
    ? addressed
    : `${addressed.trimEnd()}\ndelegation:\n  max_spawn_depth: 2\n`;
  if (next !== text) writeFileSync(file, next);
}
const authFile = join(home, "auth.json");
if (existsSync(authFile)) {
  const auth = JSON.parse(readFileSync(authFile, "utf8"));
  let changed = false;
  for (const entry of auth.credential_pool?.["custom:novogent-fake"] ?? []) {
    if (typeof entry.base_url !== "string") continue;
    const next = entry.base_url.replace(fakeApiPattern, fakeApi);
    if (next !== entry.base_url) {
      entry.base_url = next;
      changed = true;
    }
  }
  if (changed) writeFileSync(authFile, JSON.stringify(auth, null, 2));
}

// Novogent's Hermes plugin: the home runs the repository's copy through a link, so an edit needs only a
// new API host (the server's restart), and the plugin is enabled for the installation's own profile
// and both test Bots, as Novogent gives it to every Bot. A companion must enforce the company policy
// on every profile before the first turn.
const pluginLink = join(home, "plugins", "novogent");
const pluginSource = join(root, "hermes-plugin");
function enablePlugin(link, source, profile) {
  if (!lstatSync(link, { throwIfNoEntry: false })) {
    mkdirSync(dirname(link), { recursive: true });
    if (process.platform === "win32") symlinkSync(source, link, "junction");
    else symlinkSync(relative(dirname(link), source), link, "dir");
  }
  if (profile) hermes("-p", profile, "plugins", "enable", "novogent", "--no-allow-tool-override");
  else hermes("plugins", "enable", "novogent");
}
enablePlugin(pluginLink, pluginSource);
for (const name of bots)
  enablePlugin(join(profilesDir, name, "plugins", "novogent"), pluginLink, name);

// Hermes 1.0 has no connection catalog: a Bot installs a connection from the address and key
// names its manage_connections call carries. A home set up earlier still holds the catalog this
// script wrote and the HERMES_OPTIONAL_MCPS line naming it, in the home's .env and in every profile
// cloned from it; nothing reads either, so both go.
rmSync(join(home, "optional-mcps"), { recursive: true, force: true });
const envFiles = [
  join(home, ".env"),
  ...(existsSync(profilesDir) ? readdirSync(profilesDir) : []).map((profile) =>
    join(profilesDir, profile, ".env"),
  ),
].filter((file) => existsSync(file));
for (const file of envFiles) {
  const text = readFileSync(file, "utf8");
  const next = text
    .split("\n")
    .filter((line) => !line.startsWith("HERMES_OPTIONAL_MCPS="))
    .join("\n");
  if (next !== text) writeFileSync(file, next);
}

if (second) inspectDevelopmentHome(root, "second");
console.log(`dev Hermes home: ${home}`);
console.log(`lock directory:  ${locks}`);
console.log(`fake model:      ${fakeApi}`);
console.log(`dev workspace:   ${workspace} -> ${realpathSync(workspace)}`);
console.log(`novogent plugin:  ${pluginLink} -> ${pluginSource}`);
if (second) {
  console.log("Use this home only through pnpm hermes:contract:multi");
} else if (company) {
  console.log(`Run this company with: pnpm dev:company ${company}`);
} else {
  console.log("Set in apps/server/.env:");
  console.log(`  HERMES_HOME=${home}`);
  console.log(`  HERMES_GATEWAY_LOCK_DIR=${locks}`);
  console.log(`  NOVOGENT_WORKSPACE=${realpathSync(workspace)}`);
}

/** The company named by `--company`, or null for the first one in .dev/hermes. */
function companyName() {
  const at = process.argv.indexOf("--company");
  if (at === -1) return null;
  const name = process.argv[at + 1] ?? "";
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(name))
    throw new Error(
      `--company takes a name of lowercase letters, digits and dashes, not "${name}".`,
    );
  return name;
}

/**
 * `.dev/workspace` links to a folder outside every git repository. Hermes walks up from a session's
 * real working directory to the nearest `.git` and gives the Bot that repository as its project (its
 * status, its AGENTS.md, the coding posture), so a workspace inside this checkout would hand every
 * development Bot the Novogent repository, which a company's working folder never is. A repository
 * the company keeps in the workspace itself is its own, so the search starts at the parent.
 */
function linkWorkspace() {
  mkdirSync(outside, { recursive: true });
  const repo = gitRoot(dirname(realpathSync(outside)));
  if (repo)
    throw new Error(
      `${outside} is inside the git repository ${repo}; set XDG_DATA_HOME (LOCALAPPDATA on Windows) to a folder outside every repository and rerun.`,
    );
  let entry = null;
  try {
    entry = lstatSync(workspace);
  } catch {
    // No workspace yet.
  }
  if (
    entry?.isSymbolicLink() &&
    existsSync(workspace) &&
    realpathSync(workspace) === realpathSync(outside)
  )
    return;
  if (entry?.isDirectory()) {
    // A workspace from before the link: its files move out, then the folder becomes the link.
    for (const name of readdirSync(workspace)) {
      const from = join(workspace, name);
      const to = join(outside, name);
      if (existsSync(to)) throw new Error(`${to} already exists; move ${from} by hand and rerun.`);
      try {
        renameSync(from, to);
      } catch {
        cpSync(from, to, { recursive: true });
        rmSync(from, { recursive: true, force: true });
      }
    }
    rmSync(workspace, { recursive: true });
  } else if (entry) rmSync(workspace, { force: true });
  mkdirSync(dirname(workspace), { recursive: true });
  if (process.platform === "win32") symlinkSync(outside, workspace, "junction");
  else symlinkSync(outside, workspace, "dir");
}

/** The nearest folder at or above `dir` that holds `.git`, as Hermes finds a session's project. */
function gitRoot(dir) {
  for (let at = dir; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}
