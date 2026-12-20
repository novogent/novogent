#!/usr/bin/env node
// Creates a development Hermes home in .dev/hermes with two test Bots (ada, bora) that use the
// fake model server (scripts/dev/fake-model.mjs). It never touches the user's own Hermes home.
// `--company <name>` creates another company's home instead, in .dev/companies/<name>, with its
// own lock directory and working folder (scripts/dev/company.mjs runs that company).
// `--no-test-bots` leaves ada and bora out, for a company a template staffs with its own Bots.
// Usage: node scripts/dev/setup-hermes.mjs [--company <name>] [--no-test-bots]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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
import { homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const company = companyName();
const base = company ? join(root, ".dev", "companies", company) : join(root, ".dev");
const home = join(base, "hermes");
const workspace = join(base, "workspace");
const port = Number(process.env.FAKE_MODEL_PORT ?? 5734);
const bots = process.argv.includes("--no-test-bots") ? [] : ["ada", "bora"];

mkdirSync(home, { recursive: true });
linkWorkspace();
// The development Hermes's own machine registry (HERMES_GATEWAY_LOCK_DIR), owner-only as Hermes
// wants; each company's gateway keeps its own.
const locks = join(base, "locks");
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
  const next = text.replace(/^(\s+api: )http:\/\/127\.0\.0\.1:\d+\/v1$/m, `$1${fakeApi}`);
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
// new API host (the server's restart), and the plugin is enabled for the installation's own profile.
const pluginLink = join(home, "plugins", "novogent");
const pluginSource = join(root, "hermes-plugin");
let linked = true;
try {
  lstatSync(pluginLink);
} catch {
  linked = false;
}
if (!linked) {
  mkdirSync(dirname(pluginLink), { recursive: true });
  if (process.platform === "win32") symlinkSync(pluginSource, pluginLink, "junction");
  else symlinkSync(relative(dirname(pluginLink), pluginSource), pluginLink, "dir");
}
hermes("plugins", "enable", "novogent");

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

console.log(`dev Hermes home: ${home}`);
console.log(`lock directory:  ${locks}`);
console.log(`fake model:      ${fakeApi}`);
console.log(`dev workspace:   ${workspace} -> ${realpathSync(workspace)}`);
console.log(`novogent plugin:  ${pluginLink} -> ${pluginSource}`);
if (company) {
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
  const data =
    process.platform === "win32"
      ? (process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"))
      : (process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"));
  const checkout = createHash("sha256").update(root).digest("hex").slice(0, 12);
  const outside = company
    ? join(data, "novogent-dev", checkout, "companies", company, "workspace")
    : join(data, "novogent-dev", checkout, "workspace");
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
