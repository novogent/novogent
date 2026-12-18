import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { connect } from "node:net";
import { dirname, isAbsolute, join } from "node:path";

import { z } from "zod";

import { hermesRoot, profileFolder, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";

/**
 * The gateway's local control socket, found the way Hermes publishes for clients on the same
 * machine (`developer-guide/gateway-internals.md`, "Local control socket"): the profile's own
 * socket, then the root's, whose gateway answers for the profiles it serves. `reload-plugins` is
 * the verb Hermes's own commands send after they change a plugin; Hermes keeps it internal, so
 * `pnpm hermes:contract` checks it at every Hermes version. POSIX only: on Windows Node cannot
 * verify who owns the pipe, which Hermes requires of a client.
 */

const SOCKET = "gateway.sock";
const POINTER = "gateway.sock.path";
const POINTER_MAX = 4096;
const REPLY_MAX = 512 * 1024;
// Hermes's own caller waits this long: discovery loads every plugin of the profile again.
const RELOAD_TIMEOUT_MS = 30_000;

/** A socket or pointer that fails Hermes's ownership checks; the client stops instead of using it. */
class ControlRefused extends Error {
  override name = "ControlRefused";
}

const own = (info: { uid: number }) => info.uid === process.getuid?.();
// Hermes names a fallback socket's folder by the canonical home; POSIX paths need no case folding.
const homeHash = (home: string) => createHash("sha256").update(home).digest("hex").slice(0, 16);
const missing = (error: unknown) =>
  error instanceof Error &&
  "code" in error &&
  (error.code === "ENOENT" || error.code === "ENOTDIR");

/** The target a home's pointer names, or null when the home has no pointer or its socket is gone. */
async function pointerTarget(home: string): Promise<string | null> {
  const handle = await open(join(home, POINTER), constants.O_RDONLY | constants.O_NOFOLLOW).catch(
    (error: unknown) => {
      if (missing(error)) return null;
      throw new ControlRefused("the control pointer cannot be opened safely");
    },
  );
  if (!handle) return null;
  try {
    const info = await handle.stat();
    if (!info.isFile() || !own(info) || (info.mode & 0o777) !== 0o600 || info.size > POINTER_MAX)
      throw new ControlRefused("the control pointer is not a private file of this user");
    const target = (await handle.readFile("utf8")).replace(/^\uFEFF/, "").trim();
    if (!isAbsolute(target) || !target.endsWith(`/hermes-gw-${homeHash(home)}/control.sock`))
      throw new ControlRefused("the control pointer names another socket");
    const folder = await lstat(dirname(target));
    if (!folder.isDirectory() || !own(folder) || (folder.mode & 0o777) !== 0o700)
      throw new ControlRefused("the control socket's folder is not private");
    const socket = await lstat(target).catch((error: unknown) => {
      if (missing(error)) return null;
      throw error;
    });
    if (!socket) return null;
    if (!socket.isSocket() || !own(socket) || (socket.mode & 0o777) !== 0o600)
      throw new ControlRefused("the control socket is not private");
    return target;
  } finally {
    await handle.close();
  }
}

/** The control socket a gateway listens on for `home`, or null when none does. */
async function socketOf(home: string): Promise<string | null> {
  const canonical = await realpath(home).catch(() => null);
  if (!canonical) return null;
  const folder = await lstat(canonical);
  // A home its group may write needs Hermes's own group check, which only its CLI does.
  if (!folder.isDirectory() || !own(folder) || folder.mode & 0o022)
    throw new ControlRefused("the Hermes home is not private to this user");
  const direct = join(canonical, SOCKET);
  const node = await lstat(direct).catch((error: unknown) => {
    if (missing(error)) return null;
    throw error;
  });
  if (!node) return pointerTarget(canonical);
  if (!node.isSocket() || !own(node))
    throw new ControlRefused("the control socket is not this user's");
  if (!(node.mode & 0o077)) return direct;
  // A shared mount that keeps a direct socket open to others is replaced by the pointer.
  const target = await pointerTarget(canonical);
  if (!target) throw new ControlRefused("the control socket is open to others");
  return target;
}

/** One request and its reply line; null when nothing listens there any more. */
function ask(path: string, request: object, timeoutMs: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const socket = connect(path);
    const chunks: Buffer[] = [];
    let size = 0;
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("the gateway did not answer in time"));
    }, timeoutMs);
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      socket.destroy();
      settle();
    };
    socket.on("connect", () => socket.write(`${JSON.stringify(request)}\n`));
    socket.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      size += chunk.length;
      const text = Buffer.concat(chunks).toString("utf8");
      const end = text.indexOf("\n");
      if (end >= 0) {
        finish(() => {
          try {
            resolve(JSON.parse(text.slice(0, end)));
          } catch {
            reject(new Error("the gateway's answer is not JSON"));
          }
        });
      } else if (size > REPLY_MAX)
        finish(() => reject(new Error("the gateway's answer is too long")));
    });
    socket.on("end", () => finish(() => reject(new Error("the gateway closed without an answer"))));
    socket.on("error", (error: NodeJS.ErrnoException) =>
      finish(() =>
        error.code === "ECONNREFUSED" || error.code === "ENOENT" ? resolve(null) : reject(error),
      ),
    );
  });
}

const reloadAnswer = z.union([
  z.object({ ok: z.literal(true), result: z.object({ reloaded: z.boolean() }) }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);

/**
 * How a Bot's plugins came through a reload: loaded again by the gateway that serves it, no gateway
 * serving it (one that starts later loads them as they are), or not reloaded, which leaves the
 * running gateway on the plugins it had until it restarts.
 */
export type PluginReload = "reloaded" | "absent" | "failed";

/**
 * Asks the gateway that serves the profile to load its plugins again, so a plugin whose files
 * changed (the Novogent plugin after an update) serves its new hooks at once and its new tools and
 * prompt sections from the Bot's next session.
 */
export async function reloadPlugins(
  install: Pick<HermesInstall, "home">,
  profile: string,
): Promise<PluginReload> {
  assertProfileName(profile);
  if (process.platform === "win32") return "failed";
  const root = hermesRoot(install);
  const home = profileFolder(install, profile);
  const candidates = profile === "default" ? [root] : [home, root];
  try {
    const canonical = await realpath(home).catch(() => null);
    if (!canonical) return "absent";
    for (const candidate of candidates) {
      const path = await socketOf(candidate);
      if (!path) continue;
      const reply = await ask(
        path,
        { protocol: 1, id: 1, verb: "reload-plugins", params: { home: canonical } },
        RELOAD_TIMEOUT_MS,
      );
      if (reply === null) continue;
      const answer = reloadAnswer.safeParse(reply);
      if (!answer.success) return "failed";
      if (answer.data.ok) {
        if (answer.data.result.reloaded) return "reloaded";
        // The root's gateway runs but serves no such profile; a later start loads it fresh.
        continue;
      }
      return "failed";
    }
    return "absent";
  } catch {
    return "failed";
  }
}
