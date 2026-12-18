import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";

/**
 * Where a profile runs its commands (`terminal.backend`), over the Hermes HTTP API at 1.0.5
 * (`hermes_cli/web_routers/tools.py`): this machine, a Docker or Podman container, a cloud sandbox,
 * another computer over SSH, or a backend a plugin adds. Hermes probes each one on every read and
 * writes the choice to the profile's own `config.yaml`, so it changes that Bot only. A chat takes
 * the new place up when a client attaches to it again (`BotConnection.reattach`).
 */

/** Hermes's probe: `ready`, `needs_setup` (selectable, but commands fail) or `unavailable`. */
export type BackendStatus = "ready" | "needs_setup" | "unavailable";

export interface TerminalBackend {
  /** Hermes's key: `local`, `docker`, `modal`, `daytona`, `ssh` or a plugin's own. */
  name: string;
  /** Hermes's English title and description, for a backend Novogent has no words of its own for. */
  label: string;
  description: string;
  active: boolean;
  status: BackendStatus;
  /** Hermes's words on what the backend still needs, or where it runs (`user@host`); null when none. */
  detail: string | null;
}

const listSchema = z.object({
  active: z.string().min(1),
  backends: z.array(
    z.object({
      name: z.string().min(1),
      label: z.string(),
      description: z.string(),
      active: z.boolean(),
      status: z.enum(["ready", "needs_setup", "unavailable"]),
      detail: z.string(),
    }),
  ),
});

const selectSchema = z.object({ ok: z.literal(true), backend: z.string().min(1) });

/** Hermes refused the choice (an unknown backend); `reason` is its own words. */
export class BackendRefused extends Error {
  override name = "BackendRefused";
  constructor(readonly reason: string) {
    super(`Hermes refused the terminal backend: ${reason}`);
  }
}

type Api = Pick<HermesApi, "request">;

export async function listBackends(
  api: Api,
  profile: string,
): Promise<{ active: string; backends: TerminalBackend[] }> {
  const result = await api.request("GET", "/api/tools/terminal/backends", {
    profile,
    schema: listSchema,
  });
  return {
    active: result.active,
    backends: result.backends.map((row) => ({
      ...row,
      description: row.description.trim(),
      detail: row.detail.trim() || null,
    })),
  };
}

/** Runs the profile's commands in `name` from its next attach on; returns the backend Hermes wrote. */
export async function selectBackend(api: Api, profile: string, name: string): Promise<string> {
  try {
    const result = await api.request("PUT", "/api/tools/terminal/backend", {
      profile,
      body: { backend: name },
      schema: selectSchema,
    });
    return result.backend;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 400) {
      const detail = error.detail;
      const reason =
        detail && typeof detail === "object" && "detail" in detail ? String(detail.detail) : "";
      throw new BackendRefused(reason);
    }
    throw error;
  }
}
