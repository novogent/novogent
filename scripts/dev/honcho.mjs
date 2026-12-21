#!/usr/bin/env node
// The development Honcho (scripts/dev/honcho.compose.yaml) for Novogent's memory: `pnpm dev:honcho`
// starts it and waits until its API answers, `pnpm dev:honcho down` stops it and keeps its data,
// `pnpm dev:honcho status` lists its services.
//
// It signs its keys with a secret kept in .dev/honcho, and writes the API's address and an admin
// key to .dev/honcho/connection.json (owner-only), which the development server and the smoke
// stacks read. The key is never printed.
import { spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const home = join(root, ".dev", "honcho");
const compose = join(root, "scripts", "dev", "honcho.compose.yaml");
const port = Number(process.env.NOVOGENT_HONCHO_PORT ?? 5736);
const envFile = join(home, "honcho.env");
const connectionFile = join(home, "connection.json");

function writePrivate(path, content) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  writeFileSync(path, content, { mode: 0o600 });
  chmodSync(path, 0o600);
}

function secret() {
  const path = join(home, "jwt-secret");
  if (!existsSync(path)) writePrivate(path, randomBytes(48).toString("hex"));
  return readFileSync(path, "utf8").trim();
}

const base64url = (value) => Buffer.from(value).toString("base64url");

/** An admin key as Honcho checks it: HS256 over `{t, ad}` with the server's secret. */
function adminKey(jwtSecret) {
  const head = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64url(JSON.stringify({ t: new Date().toISOString(), ad: true }));
  const signature = createHmac("sha256", jwtSecret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${signature}`;
}

function docker(args, inherit = true) {
  const result = spawnSync("docker", ["compose", "-f", compose, ...args], {
    stdio: inherit ? "inherit" : "pipe",
    env: { ...process.env, NOVOGENT_HONCHO_ENV: envFile, NOVOGENT_HONCHO_PORT: String(port) },
  });
  if (result.error) {
    console.error(`docker could not run: ${result.error.message}`);
    process.exit(1);
  }
  return result.status ?? 1;
}

const command = process.argv[2] ?? "up";
if (command === "up") {
  const jwtSecret = secret();
  writePrivate(envFile, `AUTH_JWT_SECRET=${jwtSecret}\n`);
  const status = docker(["up", "--detach", "--wait"]);
  if (status !== 0) process.exit(status);
  const url = `http://127.0.0.1:${port}`;
  writePrivate(connectionFile, `${JSON.stringify({ url, key: adminKey(jwtSecret) }, null, 2)}\n`);
  console.log(`development Honcho: ${url}`);
  console.log(`connection:         ${connectionFile} (address and admin key, owner-only)`);
} else if (command === "down") {
  if (!existsSync(envFile)) writePrivate(envFile, "");
  process.exit(docker(["down"]));
} else if (command === "status") {
  if (!existsSync(envFile)) writePrivate(envFile, "");
  process.exit(docker(["ps"]));
} else {
  console.error("usage: pnpm dev:honcho [up|down|status]");
  process.exit(2);
}
