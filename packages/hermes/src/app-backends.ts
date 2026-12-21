import { randomBytes } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { hermesRoot } from "./install";

// An app's server part (ADR-028) runs as a Hermes plugin of the main profile: a dashboard plugin
// whose API Hermes imports and mounts under /api/plugins/<plugin>/ on the API host this server owns.
// Hermes installs plugins only from its catalog or Git, so the folder is placed by hand (the way
// `plugins adopt` names) and turned on, reloaded and removed through Hermes's own plugin routes.

/** The Hermes plugin an app's server part runs as. */
export const appPluginName = (app: string) => `novogent-app-${app}`;

/** The file of the server part Hermes loads, which defines `router`. */
export const APP_BACKEND_ENTRY = "app.py";

const APP_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
/** Novogent's own route on the plugin, which says which server part runs and why it did not load. */
const STATE_PATH = "_novogent/state";
/** The most a server part's answer holds, so one answer cannot fill the server's memory. */
const ANSWER_MAX = 1024 * 1024;
/** How long a call may run; a handler that blocks holds Hermes's other requests meanwhile. */
const CALL_TIMEOUT_MS = 30_000;

// Hermes imports this as the plugin's API. It loads app.py under the module name Hermes reloads with
// the plugin (`hermes_dashboard_plugin_<name>_*`) and keeps an import error for the state route, so
// a broken app.py is told to its Bot instead of leaving the plugin without routes.
const entry = (
  digest: string,
) => `# Written by Novogent for an app's server part; the app's code is ${APP_BACKEND_ENTRY}.
import importlib.util
import pathlib
import sys
import traceback

from fastapi import APIRouter

DIGEST = ${JSON.stringify(digest)}
router = APIRouter()
_error = None
try:
    _spec = importlib.util.spec_from_file_location(__name__ + "_app", pathlib.Path(__file__).with_name(${JSON.stringify(APP_BACKEND_ENTRY)}))
    _module = importlib.util.module_from_spec(_spec)
    sys.modules[_spec.name] = _module
    _spec.loader.exec_module(_module)
    _routes = getattr(_module, "router", None)
    if not isinstance(_routes, APIRouter):
        raise TypeError("${APP_BACKEND_ENTRY} defines no router = APIRouter()")
    router.include_router(_routes)
except Exception:
    _error = traceback.format_exc(limit=8)[-4000:]


@router.get("/${STATE_PATH}")
async def _novogent_state():
    return {"digest": DIGEST, "error": _error}
`;

/** One file of a server part, by its path inside the app's server folder. */
export interface AppBackendFile {
  path: string;
  bytes: Buffer;
}

/** Hermes would not run the server part: its scan refused it, or `app.py` failed to load. */
export class AppBackendRefused extends Error {
  override name = "AppBackendRefused";
}

/** A call the server part did not answer in time. */
export class AppBackendTimeout extends Error {
  override name = "AppBackendTimeout";
}

type Hub = Pick<HermesHub, "install"> & { api: Pick<HermesApi, "request" | "fetch"> };

function pluginFolder(hub: Hub, app: string): string {
  if (!APP_NAME.test(app)) throw new Error(`Invalid app name: ${JSON.stringify(app)}`);
  return join(hermesRoot(hub.install), "plugins", appPluginName(app));
}

const answerSchema = z
  .object({
    ok: z.boolean(),
    error: z.string().nullish(),
    unchanged: z.boolean().nullish(),
  })
  .loose();
const stateSchema = z.object({ digest: z.string(), error: z.string().nullable() });

/** The server part the plugin runs now and its load error; null when Hermes serves none. */
async function runningState(hub: Hub, name: string) {
  try {
    return await hub.api.request("GET", `/api/plugins/${name}/${STATE_PATH}`, {
      schema: stateSchema,
      timeoutMs: 60_000,
    });
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return null;
    throw error;
  }
}

async function writeFolder(folder: string, files: Record<string, string | Buffer>) {
  for (const [path, bytes] of Object.entries(files)) {
    const at = resolve(folder, path);
    if (!at.startsWith(folder + sep)) throw new Error(`Invalid server file path: ${path}`);
    await mkdir(dirname(at), { recursive: true });
    await writeFile(at, bytes);
  }
}

/**
 * Has Hermes run `files` as the server part of `app`: placed as its plugin, turned on the first
 * time and reloaded after. When Hermes refuses them or `app.py` does not load, the earlier server
 * part is put back and keeps serving, and the refusal says why.
 */
export async function installAppBackend(
  hub: Hub,
  app: string,
  backend: { title: string; digest: string; files: readonly AppBackendFile[] },
): Promise<void> {
  const target = pluginFolder(hub, app);
  const name = appPluginName(app);
  const root = hermesRoot(hub.install);
  const staging = join(root, ".novogent-staging", `${name}-${randomBytes(6).toString("hex")}`);
  const previous = `${staging}-previous`;
  let had = false;
  try {
    await writeFolder(staging, {
      "plugin.yaml": `name: ${name}\nversion: 0.0.0\ndescription: ${JSON.stringify(`The server part of the Novogent app ${backend.title}`)}\n`,
      "__init__.py": "def register(ctx):\n    pass\n",
      ...Object.fromEntries(backend.files.map((file) => [`dashboard/${file.path}`, file.bytes])),
      "dashboard/manifest.json": JSON.stringify({
        name,
        label: backend.title,
        tab: { path: `/${name}`, hidden: true },
        api: "novogent_entry.py",
      }),
      "dashboard/novogent_entry.py": entry(backend.digest),
    });
    await mkdir(dirname(target), { recursive: true });
    had = await rename(target, previous).then(
      () => true,
      (error: unknown) => {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") return false;
        throw error;
      },
    );
    await rename(staging, target);
  } catch (error) {
    if (had) await rename(previous, target).catch(() => undefined);
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
  try {
    const enabled = answerSchema.parse(
      await hub.api.request("POST", `/api/dashboard/agent-plugins/${name}/enable`, {
        schema: z.unknown(),
        timeoutMs: 120_000,
      }),
    );
    if (!enabled.ok)
      throw new AppBackendRefused(enabled.error ?? "Hermes did not turn the server part on.");
    if (enabled.unchanged) {
      const live = answerSchema.parse(
        await hub.api.request("POST", "/api/dashboard/agent-plugins/activate", {
          body: { name, home: root },
          schema: z.unknown(),
          timeoutMs: 120_000,
        }),
      );
      if (!live.ok)
        throw new AppBackendRefused(live.error ?? "Hermes did not load the server part.");
    }
    const state = await runningState(hub, name);
    if (state?.error) throw new AppBackendRefused(state.error);
    if (state?.digest !== backend.digest)
      throw new AppBackendRefused("Hermes did not load the new server part; its log says why.");
    await rm(previous, { recursive: true, force: true });
  } catch (error) {
    // With no earlier part, Hermes's own removal also drops the plugin from its config and routes.
    if (!had)
      await hub.api
        .request("DELETE", `/api/dashboard/agent-plugins/${name}`, {
          schema: z.unknown(),
          timeoutMs: 120_000,
        })
        .catch(() => undefined);
    await rm(target, { recursive: true, force: true });
    if (had) {
      await rename(previous, target);
      // Hermes still serves the earlier modules; reloading reads the folder that is back.
      await hub.api
        .request("POST", "/api/dashboard/agent-plugins/activate", {
          body: { name, home: root },
          schema: z.unknown(),
          timeoutMs: 120_000,
        })
        .catch(() => undefined);
    }
    throw error;
  }
}

/** The digest of the server part Hermes runs for `app` now, null when it runs none. */
export async function runningAppBackend(hub: Hub, app: string): Promise<string | null> {
  pluginFolder(hub, app);
  const state = await runningState(hub, appPluginName(app));
  return state && !state.error ? state.digest : null;
}

/** Has Hermes stop serving the server part of `app` and remove its plugin; none is no change. */
export async function removeAppBackend(hub: Hub, app: string): Promise<void> {
  const folder = pluginFolder(hub, app);
  const answer = answerSchema.parse(
    await hub.api.request("DELETE", `/api/dashboard/agent-plugins/${appPluginName(app)}`, {
      schema: z.unknown(),
      timeoutMs: 120_000,
    }),
  );
  // Hermes answers not found for a plugin it does not have; a folder it never listed goes too.
  if (!answer.ok) await rm(folder, { recursive: true, force: true });
}

/** Who a call to a server part is made for, as the part reads it from its headers. */
export interface AppBackendCaller {
  person: { id: string; name: string; owner: boolean } | null;
  /** The Bot that made the call, for a Bot acting for the person or on its own. */
  bot: string | null;
}

/**
 * Calls the server part of `app` for `caller`, who reaches it as `X-Novogent-Person` (base64url
 * JSON) and `X-Novogent-Bot`. Only this server reaches Hermes's API, so a page cannot forge either.
 * Every answer comes back with its status, a JSON body parsed and any other kept as text.
 */
export async function callAppBackend(
  hub: Hub,
  app: string,
  request: {
    method: string;
    path: string;
    query?: Record<string, string>;
    body?: unknown;
    caller: AppBackendCaller;
  },
): Promise<{ status: number; body: unknown }> {
  pluginFolder(hub, app);
  const headers: Record<string, string> = {};
  if (request.caller.person)
    headers["x-novogent-person"] = Buffer.from(JSON.stringify(request.caller.person)).toString(
      "base64url",
    );
  if (request.caller.bot) headers["x-novogent-bot"] = request.caller.bot;
  if (request.body !== undefined) headers["content-type"] = "application/json";
  let response: Response;
  try {
    response = await hub.api.fetch(
      request.method,
      `/api/plugins/${appPluginName(app)}/${request.path}`,
      {
        query: request.query,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        headers,
        timeoutMs: CALL_TIMEOUT_MS,
      },
    );
  } catch (error) {
    if (error instanceof HermesApiError)
      return { status: error.status, body: error.detail ?? null };
    if (error instanceof Error && error.name === "TimeoutError")
      throw new AppBackendTimeout(
        `The server part did not answer within ${CALL_TIMEOUT_MS / 1000} s.`,
      );
    throw error;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > ANSWER_MAX)
    return { status: 502, body: `The server part answered more than ${ANSWER_MAX / 1024} KB.` };
  const text = bytes.toString("utf8");
  if (!text) return { status: response.status, body: null };
  if ((response.headers.get("content-type") ?? "").includes("json")) {
    try {
      return { status: response.status, body: JSON.parse(text) };
    } catch {
      // A body that says JSON but is not comes back as text.
    }
  }
  return { status: response.status, body: text };
}
