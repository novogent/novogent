import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { get } from "node:http";
import { connect } from "node:net";
import { basename, join } from "node:path";

import { z } from "zod";

import { serviceHome, type Layout } from "./layout";

const portSchema = z.number().int().min(1).max(65535);
const listeningSchema = z.object({
  /** The installation's port. */
  port: portSchema,
  /** Where the process that holds it proves itself, and the key it proves itself with. */
  proof: z.object({ port: portSchema, key: z.string().min(64) }),
});
export type Listening = z.infer<typeof listeningSchema>;

/** Where the server that runs says which port it holds; only the owner reads it. */
export const listeningFile = (home: string) => join(home, "listening.json");

/** What only a process that knows `key` answers to `challenge`. */
export const proofOf = (key: string, challenge: string) =>
  createHmac("sha256", key).update(challenge).digest("hex");

/** Whatever answers on the loopback `port` to one line; empty when nothing does. */
function answerTo(port: number, line: string): Promise<string> {
  return new Promise((done) => {
    let text = "";
    const socket = connect({ host: "127.0.0.1", port }, () => socket.write(`${line}\n`));
    socket.setTimeout(3_000, () => socket.destroy());
    socket.setEncoding("utf8").on("data", (chunk: string) => {
      text += chunk;
      if (text.length >= 64) socket.destroy();
    });
    socket.once("error", () => socket.destroy());
    socket.once("close", () => done(text));
  });
}

/**
 * The port the installation's own server holds, or null while none does. Any account of this
 * computer can answer on a port the server left, and a process id is given out again, so the
 * server's process answers a fresh challenge with a key it keeps in the owner's private folder.
 */
export async function listeningPort(home: string): Promise<number | null> {
  let listening: Listening;
  try {
    listening = listeningSchema.parse(JSON.parse(readFileSync(listeningFile(home), "utf8")));
  } catch {
    return null;
  }
  const { port, proof } = listening;
  const challenge = randomBytes(32).toString("hex");
  return (await answerTo(proof.port, challenge)) === proofOf(proof.key, challenge) ? port : null;
}

/** The version the health route on `port` names for `host`; null when it does not answer. */
function healthOn(port: number, host: string): Promise<string | null> {
  return new Promise((done) => {
    // `fetch` sets the Host header itself, and a workspace is told apart by it.
    const request = get(
      {
        host: "127.0.0.1",
        port,
        path: "/api/health",
        headers: { host },
        agent: false,
        timeout: 3_000,
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
        response.once("error", () => done(null));
        response.once("end", () => {
          if (response.statusCode !== 200) return done(null);
          try {
            done(z.object({ version: z.string().catch("") }).parse(JSON.parse(text)).version);
          } catch {
            done(null);
          }
        });
      },
    );
    request.once("timeout", () => request.destroy());
    request.once("error", () => done(null));
  });
}

/**
 * Asks the installation's own server its version until it answers, or gives up after `timeoutMs`;
 * whoever else answers on `port` meanwhile is not asked. A workspace answers through the
 * installation's one server, which serves it only while it holds the workspace's port too.
 */
export async function waitForServer(
  layout: Layout,
  port: number,
  timeoutMs = 90_000,
): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  const root = serviceHome(layout.home);
  while (Date.now() < deadline) {
    const main = await listeningPort(root);
    if (main !== null && (root !== layout.home || main === port)) {
      const name = root === layout.home ? "127.0.0.1" : `${basename(layout.home)}.localhost`;
      const version = await healthOn(main, `${name}:${main}`);
      if (version !== null) return version;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  return null;
}

/**
 * Whether something answers as a server on `port`, whoever runs it: enough to keep a port this
 * installation had, never enough to hand it a secret.
 */
export const answersOn = async (port: number): Promise<boolean> =>
  (await healthOn(port, `127.0.0.1:${port}`)) !== null;

/**
 * Whether the installation still waits for its first account, through the public `access.status`
 * on the server's OpenAPI path; null when the server does not answer. Ask it only after
 * {@link waitForServer} answered: the owner code goes to whoever this says waits for it.
 */
export async function waitsForOwner(port: number): Promise<boolean | null> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api-reference/access/status`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(5_000),
    });
    const status = z
      .object({ signUp: z.enum(["owner", "invitation"]) })
      .safeParse(response.ok ? await response.json() : null);
    return status.success ? status.data.signUp === "owner" : null;
  } catch {
    return null;
  }
}

/** The sign-in page with the owner code in its fragment, which never reaches a server or a log. */
export const setupLink = (url: string, code: string) =>
  `${url.replace(/\/$/, "")}/login#owner=${encodeURIComponent(code)}`;
