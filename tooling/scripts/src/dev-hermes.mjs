import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { parseDocument } from "yaml";

const repository = resolve(import.meta.dirname, "../../..");
export const fakeModelScript = join(repository, "scripts/dev/fake-model.mjs");
export const fakeModelSource = () =>
  createHash("sha256").update(readFileSync(fakeModelScript)).digest("hex").slice(0, 16);

/** One of the workspaces `pnpm smoke` divides its specs over: `smoke-1`, `smoke-2` and so on. */
export const isSmokeWorkspace = (variant) => /^smoke-[1-9]$/.test(variant);

export function developmentPaths(root, variant = "primary", company) {
  if (variant !== "primary" && variant !== "second" && !isSmokeWorkspace(variant))
    throw new Error("Unknown development home");
  const relative = company
    ? ["companies", company]
    : variant === "second"
      ? ["multi-hermes", "second"]
      : variant === "primary"
        ? []
        : ["companies", variant];
  const base = join(root, ".dev", ...relative);
  const data =
    process.platform === "win32"
      ? (process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"))
      : (process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"));
  const checkout = createHash("sha256").update(root).digest("hex").slice(0, 12);
  return {
    home: join(base, "hermes"),
    locks: join(base, "locks"),
    workspace: join(base, "workspace"),
    outside: join(data, "novogent-dev", checkout, ...relative, "workspace"),
  };
}

// Reject links in ancestors as well as a symlink at the final path. Check before mkdir during setup.
function literalPath(path, creating, file = false) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat && creating && dirname(path) !== path) return literalPath(dirname(path), true);
  if (
    !stat ||
    stat.isSymbolicLink() ||
    realpathSync(path) !== path ||
    (file ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory())
  )
    throw new Error("Missing or aliased development Hermes path");
  const realHome = join(homedir(), ".hermes");
  const production = existsSync(realHome) ? realpathSync(realHome) : realHome;
  if (path === production || path.startsWith(production + sep))
    throw new Error("Development paths cannot use a real Hermes home");
}

function fakePort(path) {
  literalPath(path, false, true);
  const doc = parseDocument(readFileSync(path, "utf8"), { logLevel: "silent" });
  if (doc.errors.length || doc.warnings.length) throw new Error("Invalid development config");
  const config = doc.toJS();
  const model = config?.model;
  const provider = config?.providers?.["novogent-fake"];
  const api = provider?.api;
  if (
    model?.provider !== "novogent-fake" ||
    !/^novogent-fake-(?:[12]|free)$/.test(model.default) ||
    typeof api !== "string" ||
    !/^http:\/\/(127\.0\.0\.1|localhost):[0-9]+\/v1$/.test(api) ||
    (model.base_url && model.base_url !== api) ||
    (provider.base_url && provider.base_url !== api)
  )
    throw new Error("Development Hermes must use the local fake model");
  const port = Number(new URL(api).port);
  if (!port) throw new Error("Missing fake model port");
  return port;
}

export function inspectDevelopmentHome(root, variant, { creating = false, profile } = {}) {
  const paths = developmentPaths(root, variant);
  const { home, locks, workspace, outside } = paths;
  for (const dir of [home, locks, outside]) literalPath(dir, creating);
  const link = lstatSync(workspace, { throwIfNoEntry: false });
  if ((!creating || link) && (!link?.isSymbolicLink() || realpathSync(workspace) !== outside))
    throw new Error("Unexpected development workspace");
  for (let at = outside; ; at = dirname(at)) {
    if (existsSync(join(at, ".git")))
      throw new Error("Development workspace is inside a repository");
    if (dirname(at) === at) break;
  }
  if (profile !== undefined && !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(profile))
    throw new Error("Invalid test profile");
  if (variant === "second") {
    const profiles = join(home, "profiles");
    literalPath(profiles, creating);
    if (creating && existsSync(profiles)) {
      for (const entry of readdirSync(profiles)) {
        literalPath(join(profiles, entry), false);
        if (entry.startsWith(".")) continue;
        if (!["ada", "bora"].includes(entry))
          throw new Error("Unexpected profile in second development home");
      }
    }
    const plugin = join(home, "plugins", "novogent");
    literalPath(dirname(plugin), creating);
    if (
      (!creating || lstatSync(plugin, { throwIfNoEntry: false })) &&
      realpathSync(plugin) !== join(root, "hermes-plugin")
    )
      throw new Error("Untrusted development plugin");
  }
  const configs = new Set([
    home,
    ...["ada", "bora", profile]
      .filter((p) => p && p !== "default")
      .map((p) => join(home, "profiles", p)),
  ]);
  const ports = new Set();
  for (const dir of configs) {
    const file = join(dir, "config.yaml");
    literalPath(dir, creating);
    if (variant === "second" && dir !== home) {
      const plugin = join(dir, "plugins", "novogent");
      literalPath(dirname(plugin), true);
      if (
        lstatSync(plugin, { throwIfNoEntry: false }) &&
        realpathSync(plugin) !== join(root, "hermes-plugin")
      )
        throw new Error("Untrusted development profile plugin");
    }
    if (creating && !lstatSync(file, { throwIfNoEntry: false })) {
      if (existsSync(dir) && readdirSync(dir).length)
        throw new Error("Unconfigured development home is not empty");
      continue;
    }
    const port = fakePort(file);
    ports.add(port);
    for (const name of ["auth.json", ".env", "state.db", "install_id"]) {
      const entry = join(dir, name);
      if (!lstatSync(entry, { throwIfNoEntry: false })) continue;
      literalPath(entry, false, true);
      if (name === "auth.json") {
        const auth = JSON.parse(readFileSync(entry, "utf8"));
        for (const credential of auth.credential_pool?.["custom:novogent-fake"] ?? []) {
          if (credential.base_url && credential.base_url !== `http://127.0.0.1:${port}/v1`)
            throw new Error("Unexpected development model credential destination");
        }
      }
    }
  }
  if (!creating && ports.size !== 1) throw new Error("Inconsistent development fake model ports");
  return { ...paths, port: [...ports][0] };
}

export function developmentHome(variant = "primary", profile) {
  return inspectDevelopmentHome(repository, variant, { profile });
}

/** Both development homes, once each is on the fake model's own port and that model answers. */
export async function developmentPair() {
  const first = developmentHome();
  const second = developmentHome("second");
  if (first.port !== 5734 || second.port !== first.port)
    throw new Error("Both development homes must use the fake model on port 5734");
  await requireContractModel(first.port);
  return { first, second };
}

export async function fakeModelAt(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/v1/models`, {
      signal: AbortSignal.timeout(3_000),
      redirect: "error",
    });
    const body = await response.json().catch(() => null);
    if (!Array.isArray(body?.data) || !body.data.some((model) => model?.id === "novogent-fake-1"))
      return false;
    return { source: body.novogent?.source ?? null, idleExit: body.novogent?.idleExit === true };
  } catch {
    return undefined;
  }
}

export async function requireContractModel(port) {
  const model = await fakeModelAt(port);
  if (!model || typeof model.source !== "string" || !/^[0-9a-f]{16}$/.test(model.source))
    throw new Error("The development fake model is unavailable");
  // The fake model answers a request without tools as a summary, independent of chat history.
  const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "novogent-fake-1",
      messages: [{ role: "user", content: "novogent contract probe" }],
      stream: false,
    }),
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  });
  const result = await response.json();
  if (result?.choices?.[0]?.message?.content !== "Fake summary")
    throw new Error("Start the current development fake model before running a contract");
}
