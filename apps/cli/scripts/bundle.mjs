// Builds the `novogent` package: the `novogent` command, the server, the web app, Novogent's Hermes
// plugin, the database migrations and the ready-made templates, laid out as `src/layout.ts` reads
// them, then packs it with npm. The package's dependencies are exactly the bare imports the server
// bundle kept, at the versions the workspace resolved, and its shrinkwrap pins everything under
// them, so an installation brings the reviewed packages with its own machine's native binding.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { builtinModules } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { shrinkwrap } from "@novogent/installer/shrinkwrap";

const cli = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(cli, "../..");
const out = join(cli, "dist", "package");
const args = new Set(process.argv.slice(2));

// Node cannot start a `.cmd` shim on its own on Windows, so pnpm and npm run through cmd.exe there.
const launch = (command, commandArgs, options = {}) =>
  process.platform === "win32" && (command === "pnpm" || command === "npm")
    ? execFileSync(
        process.env.ComSpec ?? "cmd.exe",
        ["/d", "/s", "/c", `${command}.cmd`, ...commandArgs],
        { cwd: root, ...options },
      )
    : execFileSync(command, commandArgs, { cwd: root, ...options });
const sh = (command, commandArgs, options = {}) =>
  launch(command, commandArgs, { stdio: "inherit", ...options });
const read = (command, commandArgs) =>
  String(launch(command, commandArgs, { encoding: "utf8" })).trim();

if (!args.has("--no-build")) {
  sh("pnpm", ["--filter", "server", "build"]);
  sh("pnpm", ["--filter", "web", "build"]);
  sh("pnpm", ["--filter", "@novogent/cli", "build"]);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const copy = (from, to, filter) => {
  if (!existsSync(from)) throw new Error(`${from} is missing; build it first`);
  cpSync(from, join(out, to), { recursive: true, ...(filter ? { filter } : {}) });
};
copy(join(cli, "dist", "bin"), "bin");
copy(join(root, "apps", "server", "dist"), "server");
// The server reads its settings' schema from its working directory when it loads.
copy(join(root, "apps", "server", ".env.schema"), join("server", ".env.schema"));
copy(join(root, "apps", "web", "dist"), "web");
copy(join(root, "hermes-plugin"), "hermes-plugin", (path) => {
  const name = basename(path);
  return name !== "tests" && name !== "__pycache__" && !name.endsWith(".pyc");
});
copy(join(root, "packages", "db", "src", "migrations"), "migrations");
copy(join(root, "templates"), "templates");
// The phone app's code is signed, so only a release brings it: `--phone=<folder>`.
const phone = process.argv.find((arg) => arg.startsWith("--phone="))?.slice(8);
if (phone) copy(phone, "phone");
copy(join(root, "LICENSE.md"), "LICENSE.md");
copy(join(root, "THIRD_PARTY_NOTICES.md"), "THIRD_PARTY_NOTICES.md");

function files(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

// tsdown keeps the server's own dependencies as imports and bundles everything else, so those are
// the package's dependencies, at the versions pnpm installed for the server.
const serverModules = join(root, "apps", "server", "node_modules");
const serverManifest = JSON.parse(
  readFileSync(join(root, "apps", "server", "package.json"), "utf8"),
);
const dependencies = Object.fromEntries(
  Object.entries(serverManifest.dependencies)
    .filter(([, range]) => !range.startsWith("workspace:"))
    .map(([name]) => [
      name,
      JSON.parse(readFileSync(realpathSync(join(serverModules, name, "package.json")), "utf8"))
        .version,
    ])
    .sort(([a], [b]) => a.localeCompare(b)),
);

// A static import the server does not declare would fail on the installed machine; dynamic
// imports in the bundles are optional integrations their code guards.
const builtins = new Set(builtinModules);
const STATIC = /^(?:import|export)\s(?:[^;"']*?\sfrom\s*)?["']([^"']+)["']/gm;
const packageName = (specifier) =>
  specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];
for (const file of [...files(join(out, "server")), ...files(join(out, "bin"))]) {
  if (!file.endsWith(".mjs")) continue;
  for (const [, specifier] of readFileSync(file, "utf8").matchAll(STATIC)) {
    if (specifier.startsWith(".") || specifier.startsWith("node:")) continue;
    if (builtins.has(specifier.split("/")[0])) continue;
    if (!(packageName(specifier) in dependencies))
      throw new Error(
        `${file} imports ${specifier}, which apps/server/package.json does not declare`,
      );
  }
}

const version = /NOVOGENT_VERSION = "([^"]+)"/.exec(
  readFileSync(join(root, "packages", "api", "src", "version.ts"), "utf8"),
)?.[1];
if (!version) throw new Error("packages/api/src/version.ts names no NOVOGENT_VERSION");
const minNode = /MIN_NODE = "([^"]+)"/.exec(
  readFileSync(join(root, "packages", "installer", "src", "detect", "system.ts"), "utf8"),
)?.[1];
const { license } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (!license) throw new Error("package.json names no license");

// A release is built from a source archive, which has no history to ask, so it names its commit.
let commit = process.argv.find((arg) => arg.startsWith("--commit="))?.slice(9) ?? null;
if (!commit)
  try {
    commit = read("git", ["rev-parse", "HEAD"]);
  } catch {
    // Built outside a checkout (a source archive): the package carries no commit.
  }

const manifest = {
  name: "novogent",
  version,
  description: "Run a company with AI employees, called Bots, on your own machine.",
  license,
  homepage: "https://github.com/novogent/novogent",
  type: "module",
  bin: { novogent: "bin/novogent.mjs" },
  files: [
    "bin",
    "server",
    "web",
    "hermes-plugin",
    "migrations",
    "templates",
    ...(phone ? ["phone"] : []),
    "npm-shrinkwrap.json",
    "LICENSE.md",
    "THIRD_PARTY_NOTICES.md",
  ],
  engines: { node: `>=${minNode}` },
  dependencies,
  novogent: { workspaces: 1, commit, builtAt: new Date().toISOString() },
};
// pnpm keeps each package it installed under `<name>@<version>`, with its peers behind a `_`.
const store = join(root, "node_modules", ".pnpm");
const stored = readdirSync(store);
const binOf = (name, at) => {
  const start = `${name.replace("/", "+")}@${at}`;
  const folder = stored.find((entry) => entry === start || entry.startsWith(`${start}_`));
  if (!folder) return null;
  const file = join(store, folder, "node_modules", name, "package.json");
  return JSON.parse(readFileSync(file, "utf8")).bin ?? null;
};
const pinned = shrinkwrap(
  readFileSync(join(root, "pnpm-lock.yaml"), "utf8"),
  "apps/server",
  manifest,
  binOf,
);
const write = (name, data) => writeFileSync(join(out, name), `${JSON.stringify(data, null, 2)}\n`);
write("package.json", manifest);
write("npm-shrinkwrap.json", pinned);
console.log(
  `novogent ${version}: ${Object.keys(dependencies).length} dependencies, ${Object.keys(pinned.packages).length - 1} packages pinned`,
);
for (const [name, at] of Object.entries(dependencies)) console.log(`  ${name} ${at}`);

if (!args.has("--no-pack")) {
  const packed = String(
    launch("npm", ["pack", "--silent", "--pack-destination", join(cli, "dist")], {
      cwd: out,
      encoding: "utf8",
    }),
  );
  console.log(join(cli, "dist", packed.trim().split("\n").pop()));
}
