import { randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { z } from "zod";

import { resolveHermesInstall } from "@novogent/hermes/install";
import { holdService } from "./backup/running";
import { portFree } from "./detect/system";
import { hookPortFor, layoutOf, physicalPath, serviceHome, type Layout } from "./layout";
import { planOf, writeServerEnv } from "./server-env";
import {
  ensureOwnerCode,
  ensureSecret,
  readEnvFile,
  readState,
  writeAtomic,
  writeState,
  type InstallState,
} from "./state";
import { installPlugin, prepareHome } from "./steps/hermes";
import { honchoPorts } from "./steps/honcho";

import { createWorkspaceSchema, workspaceIdSchema, type WorkspaceStep } from "./workspace-schemas";

const entry = z.strictObject({
  id: workspaceIdSchema,
  ...createWorkspaceSchema.shape,
  port: z.number().int().min(1).max(65529),
});
const registry = z.strictObject({
  schema: z.literal(1),
  primary: z.literal("main"),
  workspaces: z.array(entry),
});
export type WorkspaceEntry = z.infer<typeof entry>;

const registryPath = (home: string) => join(home, "workspaces.json");

function ports(port: number) {
  const { api, db } = honchoPorts(port);
  return [port, hookPortFor(port), api, db];
}

function save(home: string, workspaces: WorkspaceEntry[]) {
  writeAtomic(
    registryPath(home),
    JSON.stringify({ schema: 1, primary: "main", workspaces }) + "\n",
    0o600,
  );
}

/** The installation itself is always the first workspace. Never relocate its data or mint new keys. */
export function adoptWorkspaces(home: string, port: number): WorkspaceEntry[] {
  if (serviceHome(home) !== home)
    throw new Error("Start the installation, not an individual workspace");
  const records = readWorkspaces(home, port);
  if (!existsSync(registryPath(home))) save(home, []);
  return records;
}

export function readWorkspaces(home: string, port: number): WorkspaceEntry[] {
  const file = registryPath(home);
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (!info) {
    const folder = join(home, "workspaces");
    if (
      existsSync(folder) &&
      readdirSync(folder).some((name) => entry.shape.id.safeParse(name).success)
    )
      throw new Error("Missing workspace registry");
    return [];
  }
  if (!info.isFile() || info.nlink !== 1) throw new Error("Unsafe workspace registry");
  const { workspaces } = registry.parse(JSON.parse(readFileSync(file, "utf8")));
  const used = new Set(ports(port));
  const ids = new Set<string>();
  for (const workspace of workspaces) {
    if (ids.has(workspace.id) || ports(workspace.port).some((n) => used.has(n)))
      throw new Error("Conflicting workspace addresses");
    ids.add(workspace.id);
    for (const n of ports(workspace.port)) used.add(n);
  }
  return workspaces;
}

export const workspaceOrigin = (id: string, port: number) =>
  `http://${entry.shape.id.parse(id)}.localhost:${port}`;

export function localOrigin(layout: Layout, port: number) {
  const root = serviceHome(layout.home);
  if (root === layout.home) return `http://localhost:${port}`;
  const primary = readState(layoutOf(root));
  if (
    !primary ||
    !readWorkspaces(root, primary.port).some(
      (item) => item.id === basename(layout.home) && item.port === port,
    )
  )
    throw new Error("Unregistered workspace");
  return workspaceOrigin(basename(layout.home), primary.port);
}

/** The port saved on a child is for callbacks. People open the address on the shared server. */
export function workspaceAddress(
  layout: Layout,
  state: InstallState,
  local = localOrigin(layout, state.port),
) {
  return state.access.kind === "local" ? local : planOf(state).url;
}

export function sharesRuntime(home: string) {
  const root = serviceHome(home);
  if (root !== home) return true;
  const state = readState(layoutOf(root));
  return readWorkspaces(root, state?.port ?? 0).length > 0;
}

/** Cookies belong to a hostname, even when two tunnels or LAN addresses use different ports. */
export function occupiedHosts(layout: Layout) {
  const root = layoutOf(serviceHome(layout.home));
  const primary = readState(root);
  const names = new Set<string>();
  if (!primary) return names;
  const all = [
    root,
    ...readWorkspaces(root.home, primary.port).map((record) =>
      workspaceLayout(root.home, record.id, []),
    ),
  ];
  if (all.length < 2) return names;
  for (const other of all) {
    if (physicalPath(other.home) === physicalPath(layout.home)) continue;
    const state = readState(other);
    if (!state) throw new Error("Missing workspace");
    const extra = readEnvFile(other.env).TRUSTED_ORIGINS ?? "";
    const local = localOrigin(other, state.port);
    for (const url of [local, workspaceAddress(other, state, local), ...extra.split(",")])
      if (url) names.add(new URL(url).hostname);
  }
  return names;
}

function below(path: string, parent: string) {
  const part = relative(parent, path);
  return part === "" || (part !== ".." && !part.startsWith(".." + sep) && !part.startsWith(sep));
}

export function workspaceLayout(home: string, id: string, protectedPaths: string[]) {
  const root = physicalPath(home);
  const base = join(root, "workspaces");
  const path = join(base, entry.shape.id.parse(id));
  if (
    physicalPath(path) !== path ||
    protectedPaths.some((value) => {
      const other = physicalPath(value);
      return below(path, other) || below(other, path);
    })
  )
    throw new Error("Overlapping workspace directories");
  const layout = layoutOf(path);
  for (const file of [
    layout.database,
    layout.secret,
    layout.ownerCode,
    layout.env,
    layout.state,
    layout.hermesHome,
    layout.hermesLocks,
    join(path, "workspace"),
  ]) {
    if (
      physicalPath(file) !== file ||
      (existsSync(file) && !lstatSync(file).isDirectory() && statSync(file).nlink !== 1)
    )
      throw new Error("Workspace path is shared");
  }
  return layout;
}

function workspaceState(layout: Layout, record: WorkspaceEntry) {
  const state = readState(layout);
  const secret = readFileSync(layout.secret, "utf8").trim();
  if (
    !state ||
    state.port !== record.port ||
    state.hermes.mode !== "separate" ||
    state.hermes.home !== layout.hermesHome ||
    state.hermes.lockDir !== layout.hermesLocks ||
    state.workspace !== join(layout.home, "workspace") ||
    secret.length < 32
  )
    throw new Error("Incomplete workspace configuration");
  return { state, secret };
}

export function installedWorkspaces(primary: Layout, installation: InstallState) {
  const protectedPaths = [
    primary.database,
    installation.workspace,
    installation.hermes.home ?? primary.hermesHome,
    installation.hermes.lockDir ?? primary.hermesLocks,
  ];
  return readWorkspaces(primary.home, installation.port).map((record) => {
    const layout = workspaceLayout(primary.home, record.id, protectedPaths);
    const { state } = workspaceState(layout, record);
    if (!statSync(layout.database).size || !statSync(layout.hermesHome).isDirectory())
      throw new Error("Workspace data missing");
    return { record, layout, state };
  });
}

export function workspaceSettings(layout: Layout, record: WorkspaceEntry, primaryPort: number) {
  const { state, secret } = workspaceState(layout, record);
  // Restore retires the previous signup code, just as on the primary installation.
  const code = ensureOwnerCode(layout.ownerCode);
  const env = readEnvFile(layout.env);
  const local = workspaceOrigin(record.id, primaryPort);
  const url = workspaceAddress(layout, state, local);
  const trusted = [local, ...(env.TRUSTED_ORIGINS ?? "").split(",")].filter(
    (origin) =>
      origin && !origin.startsWith("http://localhost:") && !origin.startsWith("http://127.0.0.1:"),
  );
  return {
    PORT: state.port,
    HOST: env.HOST === "0.0.0.0" ? "0.0.0.0" : "127.0.0.1",
    TRUSTED_PROXIES: env.TRUSTED_PROXIES,
    NOVOGENT_HOOK_PORT: hookPortFor(state.port),
    NOVOGENT_HOME: layout.home,
    NOVOGENT_WORKSPACE: state.workspace,
    DATABASE_URL: `file:${layout.database}`,
    HERMES_HOME: layout.hermesHome,
    HERMES_GATEWAY_LOCK_DIR: layout.hermesLocks,
    HERMES_BIN: state.hermes.bin,
    HERMES_AGENT_DIR: state.hermes.agentDir,
    NOVOGENT_OWNER_CODE: code,
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: url,
    CORS_ORIGIN: url,
    TRUSTED_ORIGINS: [...new Set(trusted)].join(","),
  };
}

async function allocatePort(used: Set<number>) {
  for (let candidate = 5841; candidate <= 65529; candidate += 10) {
    const block = ports(candidate);
    if (block.some((port) => used.has(port))) continue;
    if ((await Promise.all(block.map((port) => portFree(port)))).every(Boolean)) return candidate;
  }
  throw new Error("No free workspace ports");
}

export interface WorkspaceSource {
  home: string;
  port: number;
  protectedPaths: string[];
  plugin: string;
  runtime: Pick<InstallState, "version" | "node" | "language" | "service" | "hermes">;
}

/** Publish only after the new database and callback listener are ready. */
export async function provisionWorkspace(
  source: WorkspaceSource,
  name: string,
  prepare: (record: WorkspaceEntry, layout: Layout) => Promise<() => Promise<void>>,
  at: (step: WorkspaceStep) => void = () => undefined,
) {
  const release = holdService(source.home);
  try {
    return await createWorkspace(source, name, prepare, at);
  } finally {
    release();
  }
}

async function createWorkspace(
  source: WorkspaceSource,
  name: string,
  prepare: (record: WorkspaceEntry, layout: Layout) => Promise<() => Promise<void>>,
  at: (step: WorkspaceStep) => void,
) {
  const { home, port, runtime } = source;
  if (!existsSync(source.plugin)) throw new Error("Missing Novogent plugin");
  at("hermes");
  const previous = adoptWorkspaces(home, port);
  const used = new Set([port, ...previous.map((one) => one.port)].flatMap(ports));
  const record = entry.parse({
    id: "ws-" + randomUUID().replaceAll("-", ""),
    name,
    port: await allocatePort(used),
  });
  const layout = workspaceLayout(home, record.id, source.protectedPaths);
  mkdirSync(dirname(layout.home), { recursive: true, mode: 0o700 });
  mkdirSync(layout.home, { mode: 0o700 });
  try {
    const now = new Date().toISOString();
    const agentDir =
      runtime.hermes.agentDir ||
      (
        await resolveHermesInstall({
          HERMES_BIN: runtime.hermes.bin,
          HERMES_HOME: layout.hermesHome,
          HERMES_GATEWAY_LOCK_DIR: layout.hermesLocks,
        })
      ).agentDir;
    const state: InstallState = {
      schema: 1,
      language: runtime.language,
      version: runtime.version,
      node: runtime.node,
      service: runtime.service,
      gatewayService: false,
      port: record.port,
      workspace: join(layout.home, "workspace"),
      access: { kind: "local" },
      hermes: {
        ...runtime.hermes,
        agentDir,
        mode: "separate",
        home: layout.hermesHome,
        lockDir: layout.hermesLocks,
      },
      installedAt: now,
      updatedAt: now,
    };
    mkdirSync(state.workspace, { mode: 0o700 });
    mkdirSync(dirname(layout.database), { mode: 0o700 });
    ensureSecret(layout.secret);
    ensureOwnerCode(layout.ownerCode);
    await prepareHome(state.hermes, state.workspace);
    at("plugin");
    if ((await installPlugin(state.hermes, source.plugin, state.workspace)) !== "linked")
      throw new Error("Workspace plugin not linked");
    writeAtomic(
      join(layout.home, "plugin-enabled"),
      `${layout.hermesHome}\n${source.plugin}\n`,
      0o600,
    );
    at("start");
    writeServerEnv(layout, state, {
      host: "127.0.0.1",
      url: workspaceOrigin(record.id, port),
      trusted: [],
    });
    writeState(layout, state);
    const abort = await prepare(record, layout);
    try {
      save(home, [...previous, record]);
    } catch (error) {
      await abort();
      throw error;
    }
    return record;
  } catch (error) {
    // A rename can succeed even if setting the registry permissions afterwards fails.
    if (!readWorkspaces(home, port).some((item) => item.id === record.id))
      rmSync(layout.home, { recursive: true, force: true });
    throw error;
  }
}
