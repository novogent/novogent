#!/usr/bin/env node
// Runs another company's Novogent on this machine for development, beside the one apps/server/.env
// configures, so the apps can be tried against two companies at once (ADR-005). The company gets its
// own development Hermes home with the Bots ada and bora (setup-hermes.mjs --company), its own
// database and sign-in secret in .dev/companies/<name>, and its own server and web app at
// http://<name>.localhost: a host of its own, because a browser keeps cookies per host and not per
// port, so the two companies' sign-ins would otherwise replace each other there. Its Bots answer
// through the fake model, which the script starts unless one already answers.
// Its Hermes webhook listener takes its own port too, since every Hermes home pins one.
// `--template <template>` sets the company up from the product's own templates/companies/<template>
// before its server starts (apps/server/scripts/company-template.ts), with the template's Bots
// instead of ada and bora, and with the demo work of scripts/dev/demo/<template> when there is one.
// A second run adds only what is missing, and the company remembers its template, so a later start
// without the flag still leaves ada and bora out.
// With no name the company is `agency`, set up from the agency template until it has applied once,
// so the second company has real work to show while the first keeps the test Bots the tests use.
// Usage: node scripts/dev/company.mjs [name, default agency] [--template <template>]
//   [--server-port 5738] [--web-port 5739] [--hook-port 5740]
// A tunnel configuration in .dev/companies/<name>/tunnel/config.yml opens the company to the internet
// while it runs: the script starts `cloudflared` with it, and the server and Vite accept the https
// address of every hostname it names. The tunnel's service is the web port, which forwards the
// server's paths.
// `pnpm dev:multi` runs it as turbo's `//#dev:company` task beside `pnpm dev`, so with no name.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const given = process.argv[2];
const DEFAULT_COMPANY = "agency";
const name = given === undefined || given.startsWith("--") ? DEFAULT_COMPANY : given;
if (!/^[a-z][a-z0-9-]{0,30}$/.test(name)) {
  console.error(
    "Usage: pnpm dev:company [name] [--template <template>] [--server-port 5738] [--web-port 5739] [--hook-port 5740]",
  );
  console.error("A name is lowercase letters, digits and dashes, such as agency or north.");
  process.exit(2);
}
const serverPort = portArgument("--server-port", 5738);
const webPort = portArgument("--web-port", 5739);
const hookPort = portArgument("--hook-port", 5740);
const dir = join(root, ".dev", "companies", name);
const templateMark = join(dir, "template");
const template =
  templateArgument() ??
  (name === DEFAULT_COMPANY && !existsSync(templateMark) ? DEFAULT_COMPANY : null);
const server = `http://${name}.localhost:${serverPort}`;
const web = `http://${name}.localhost:${webPort}`;
const tunnelConfig = join(dir, "tunnel", "config.yml");
const publicHosts = existsSync(tunnelConfig)
  ? [
      ...readFileSync(tunnelConfig, "utf8").matchAll(/^\s*-?\s*hostname:\s*["']?([a-z0-9.-]+)/gim),
    ].map((match) => match[1].toLowerCase())
  : [];
const bin = (packageDir, tool) => join(root, packageDir, "node_modules", ".bin", tool);

// The company's Hermes home, Bots, lock directory and working folder; what exists is kept. A
// template company gets its Bots from the template, not the test Bots.
const templated = template !== null || existsSync(templateMark);
execFileSync(
  process.execPath,
  [
    join(root, "scripts/dev/setup-hermes.mjs"),
    "--company",
    name,
    ...(templated ? ["--no-test-bots"] : []),
  ],
  { cwd: root, stdio: "inherit" },
);

// Sign-ins outlive a restart, so the secret is kept beside the database, owner-only, never printed.
const secretFile = join(dir, "auth-secret");
if (!existsSync(secretFile))
  writeFileSync(secretFile, randomBytes(32).toString("hex"), { mode: 0o600 });
const secret = readFileSync(secretFile, "utf8").trim();

const base = { ...process.env, NODE_ENV: "development" };
// Only the server gets a Hermes home, and only this company's.
delete base.HERMES_HOME;
const databaseUrl = `file:${join(dir, "novogent.db")}`;
execFileSync(bin("packages/db", "drizzle-kit"), ["push", "--force"], {
  cwd: join(root, "packages/db"),
  env: { ...base, DATABASE_URL: databaseUrl },
  stdio: "inherit",
});
const companyEnv = {
  DATABASE_URL: databaseUrl,
  HERMES_HOME: join(dir, "hermes"),
  HERMES_GATEWAY_LOCK_DIR: join(dir, "locks"),
  NOVOGENT_WORKSPACE: realpathSync(join(dir, "workspace")),
};

let stopping = false;
const children = [];

// The fake model the company's Hermes is set up with; one already running, such as the first
// company's or `pnpm dev:fake-model`, is shared. It answers before a template applies, because a
// card the template moves to ready starts a turn.
if (!(await modelAnswers())) {
  children.push(
    start("fake model", process.execPath, [join(root, "scripts/dev/fake-model.mjs")], ".", base),
  );
  for (let tries = 0; !(await modelAnswers()); tries += 1) {
    if (stopping || tries === 50) {
      console.error(`${name}: the fake model does not answer on 127.0.0.1:5734.`);
      stop(1);
      process.exit(1);
    }
    await sleep(200);
  }
}

if (template !== null) {
  try {
    execFileSync(bin("apps/server", "tsx"), ["scripts/company-template.ts", template], {
      cwd: join(root, "apps/server"),
      env: { ...base, ...companyEnv },
      stdio: "inherit",
    });
  } catch {
    console.error(`${name}: the template ${template} did not apply; stopping the company.`);
    stop(1);
    process.exit(1);
  }
  writeFileSync(templateMark, `${template}\n`);
}

children.push(
  // Every variable apps/server/.env sets is set here, so none of the first company's leaks in.
  start("server", bin("apps/server", "tsx"), ["watch", "src/index.ts"], "apps/server", {
    ...base,
    ...companyEnv,
    PORT: String(serverPort),
    NOVOGENT_HOOK_PORT: String(hookPort),
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: server,
    CORS_ORIGIN: web,
    TRUSTED_ORIGINS: [web, ...publicHosts.map((host) => `https://${host}`)].join(","),
  }),
  start(
    "web",
    bin("apps/web", "vite"),
    [
      "dev",
      "--config",
      join(root, "scripts/dev/company.vite.config.mjs"),
      "--port",
      String(webPort),
      "--strictPort",
    ],
    "apps/web",
    {
      ...base,
      VITE_SERVER_URL: server,
      NOVOGENT_VITE_CACHE: join(root, ".cache", "companies", name),
      // Vite refuses a host it was not told about; this is its own variable for naming more.
      ...(publicHosts.length > 0
        ? { __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: publicHosts.join(",") }
        : {}),
    },
  ),
  ...(publicHosts.length > 0
    ? [
        start(
          "tunnel",
          "cloudflared",
          ["tunnel", "--no-autoupdate", "--config", tunnelConfig, "run"],
          ".",
          base,
        ),
      ]
    : []),
);
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
console.log(`\n${name}: web app ${web}  server ${server}  data ${dir}`);
for (const host of publicHosts) console.log(`${name}: open to the internet at https://${host}`);
console.log("");

function start(label, command, args, cwd, env) {
  const child = spawn(command, args, { cwd: join(root, cwd), env, stdio: "inherit" });
  child.on("error", (error) => {
    if (stopping) return;
    console.error(`${name}: the ${label} did not start (${error.message}); stopping the company.`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`${name}: the ${label} stopped (${signal ?? code}); stopping the company.`);
    stop(code ?? 1);
  });
  return child;
}

function modelAnswers() {
  return fetch("http://127.0.0.1:5734/v1/models", { signal: AbortSignal.timeout(2_000) }).then(
    (response) => response.ok,
    () => false,
  );
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
}

/** The template `--template` names, or null; it must be a folder of templates/companies. */
function templateArgument() {
  const at = process.argv.indexOf("--template");
  if (at === -1) return null;
  const given = process.argv[at + 1] ?? "";
  if (
    !/^[a-z][a-z0-9-]{0,30}$/.test(given) ||
    !existsSync(join(root, "templates/companies", given, "template.json"))
  ) {
    console.error(`--template takes a folder of templates/companies, not "${given}".`);
    process.exit(2);
  }
  return given;
}

function portArgument(flag, fallback) {
  const at = process.argv.indexOf(flag);
  if (at === -1) return fallback;
  const port = Number(process.argv[at + 1]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    console.error(`${flag} takes a port from 1024 to 65535.`);
    process.exit(2);
  }
  return port;
}
