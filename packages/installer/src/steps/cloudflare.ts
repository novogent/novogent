import { spawn } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { z } from "zod";

import { serverSocket, type Layout } from "../layout";
import { run, which } from "../run";
import type { Ui } from "../ui";

// Cloudflare Tunnel: the connector dials out to Cloudflare, so the machine opens no port and gets a
// fixed HTTPS address on the company's domain (plan 6.4). Novogent drives Cloudflare's own
// `cloudflared`; the person signs in to Cloudflare in the browser and Novogent never sees a password.

const RELEASES = "https://github.com/cloudflare/cloudflared/releases/latest/download";

function assetName(): { name: string; archive: boolean } {
  const arch = process.arch === "arm64" ? "arm64" : process.arch === "arm" ? "arm" : "amd64";
  if (process.platform === "linux") return { name: `cloudflared-linux-${arch}`, archive: false };
  if (process.platform === "darwin")
    return { name: `cloudflared-darwin-${arch}.tgz`, archive: true };
  if (process.platform === "win32")
    return { name: "cloudflared-windows-amd64.exe", archive: false };
  throw new Error(`No cloudflared build for ${process.platform}`);
}

const ownBinary = (layout: Layout) =>
  join(layout.bin, process.platform === "win32" ? "cloudflared.exe" : "cloudflared");

/** The cloudflared to run: the one on PATH, else the one this installation downloaded. */
export function findCloudflared(layout: Layout): string | null {
  return which("cloudflared") ?? (existsSync(ownBinary(layout)) ? ownBinary(layout) : null);
}

/** Downloads Cloudflare's latest cloudflared release into the installation's own `bin/`. */
export async function downloadCloudflared(layout: Layout): Promise<string> {
  const { name, archive } = assetName();
  const response = await fetch(`${RELEASES}/${name}`, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error(`${RELEASES}/${name} answered ${response.status}`);
  mkdirSync(layout.bin, { recursive: true, mode: 0o700 });
  const bytes = Buffer.from(await response.arrayBuffer());
  const target = ownBinary(layout);
  if (archive) {
    const tarball = join(layout.bin, name);
    writeFileSync(tarball, bytes);
    const unpacked = await run("tar", ["-xzf", tarball, "-C", layout.bin]);
    rmSync(tarball, { force: true });
    if (!unpacked.ok) throw new Error(`tar: ${unpacked.stderr.trim()}`);
  } else writeFileSync(target, bytes);
  if (process.platform !== "win32") chmodSync(target, 0o755);
  const version = await run(target, ["--version"], { timeoutMs: 20_000 });
  if (!version.ok)
    throw new Error(`The downloaded cloudflared does not run: ${version.stderr.trim()}`);
  return target;
}

/** The certificate `cloudflared tunnel login` leaves after the browser sign-in. */
export const originCert = () => join(homedir(), ".cloudflared", "cert.pem");

/** Opens Cloudflare's sign-in in the browser (cloudflared prints the link too) and waits for it. */
export const login = (attach: Ui["attach"], bin: string) => attach(bin, ["tunnel", "login"]);

// cloudflared prints the sign-in link on stderr, on a line of its own; whitespace after it means
// the whole link arrived.
const SIGN_IN_LINK = /(https:\/\/\S+)\s/;

/**
 * Signs in to Cloudflare without a terminal: `onLink` gets the link cloudflared prints, which the
 * person opens on any device, and the promise says whether the certificate arrived. Cloudflare
 * holds each poll up to a minute, ten times, before cloudflared gives up.
 */
export function loginWithLink(
  bin: string,
  onLink: (url: string) => void,
  signal?: AbortSignal,
): Promise<boolean> {
  return new Promise((done) => {
    const child = spawn(bin, ["tunnel", "login"], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      ...(signal ? { signal } : {}),
    });
    let output = "";
    let linked = false;
    const read = (chunk: Buffer) => {
      if (linked) return;
      output += chunk.toString();
      const link = SIGN_IN_LINK.exec(output)?.[1];
      if (link) {
        linked = true;
        onLink(link);
      }
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", () => done(false));
    child.on("close", (code) => done(code === 0 && existsSync(originCert())));
  });
}

const tunnelSchema = z.object({ id: z.string().min(1), name: z.string().min(1) }).loose();

const tunnelFiles = (layout: Layout) => ({
  credentials: join(layout.tunnel, "credentials.json"),
  config: join(layout.tunnel, "config.yml"),
  token: join(layout.tunnel, "token"),
});

/**
 * Creates the named tunnel, or reuses one of that name; a reused tunnel whose credentials are not
 * here gets them again with `cloudflared tunnel token`.
 */
export async function createTunnel(bin: string, layout: Layout, name: string) {
  mkdirSync(layout.tunnel, { recursive: true, mode: 0o700 });
  const cert = ["--origincert", originCert()];
  const listed = await run(bin, ["tunnel", ...cert, "list", "--output", "json", "--name", name]);
  const existing = listed.ok
    ? z.array(tunnelSchema).safeParse(JSON.parse(listed.stdout || "[]"))
    : null;
  const found = existing?.success
    ? existing.data.find((tunnel) => tunnel.name === name)
    : undefined;
  const { credentials } = tunnelFiles(layout);
  if (found) {
    // The same tunnel again (a rerun, another machine): its credentials come back from Cloudflare.
    // cloudflared refuses to write over a credentials file, and the running connector keeps the
    // old one until the new one is whole, so they land beside it and replace it in one rename.
    const fresh = `${credentials}.new`;
    rmSync(fresh, { force: true });
    const token = await run(bin, ["tunnel", ...cert, "token", "--cred-file", fresh, found.id]);
    if (!token.ok) throw new Error(token.stderr.trim() || "cloudflared tunnel token failed");
    renameSync(fresh, credentials);
    return { id: found.id, name: found.name, reused: true };
  }
  rmSync(credentials, { force: true });
  const created = await run(bin, [
    "tunnel",
    ...cert,
    "create",
    "--output",
    "json",
    "--cred-file",
    credentials,
    name,
  ]);
  if (!created.ok) throw new Error(created.stderr.trim() || "cloudflared tunnel create failed");
  const tunnel = tunnelSchema.parse(JSON.parse(created.stdout));
  return { id: tunnel.id, name: tunnel.name, reused: false };
}

/** Points `hostname` at the tunnel with a DNS record in the person's Cloudflare zone. */
export async function routeDns(bin: string, id: string, hostname: string, overwrite: boolean) {
  return run(bin, [
    "tunnel",
    "--origincert",
    originCert(),
    "route",
    "dns",
    ...(overwrite ? ["--overwrite-dns"] : []),
    id,
    hostname,
  ]);
}

/**
 * The connector's settings: the hostname goes to the server, through its private socket where it has
 * one, and anything else is a 404. False when the file already said so.
 */
export function writeTunnelConfig(
  layout: Layout,
  id: string,
  hostname: string,
  port: number,
): boolean {
  const files = tunnelFiles(layout);
  const socket = serverSocket(layout);
  const text = [
    `tunnel: ${id}`,
    `credentials-file: ${JSON.stringify(files.credentials)}`,
    "ingress:",
    `  - hostname: ${JSON.stringify(hostname)}`,
    `    service: ${JSON.stringify(socket ? `unix:${socket}` : `http://127.0.0.1:${port}`)}`,
    "  - service: http_status:404",
    "",
  ].join("\n");
  if (existsSync(files.config) && readFileSync(files.config, "utf8") === text) return false;
  writeFileSync(files.config, text, { mode: 0o600 });
  return true;
}

/** Keeps a dashboard tunnel's token owner-only; the service reads it with `--token-file`. */
export function writeToken(layout: Layout, token: string): string {
  mkdirSync(layout.tunnel, { recursive: true, mode: 0o700 });
  const file = tunnelFiles(layout).token;
  writeFileSync(file, `${token.trim()}\n`, { mode: 0o600 });
  return file;
}

/**
 * The connector's command line for its service, by kind of tunnel. Told to stop, it takes no new
 * request and lets go of the open ones in a second instead of thirty: the server stops with it.
 */
export function connectorCommand(
  bin: string,
  layout: Layout,
  tunnel: "config" | "token",
): string[] {
  const base = [bin, "tunnel", "--no-autoupdate", "--grace-period", "1s"];
  if (tunnel === "config") return [...base, "--config", tunnelFiles(layout).config, "run"];
  return [...base, "run", "--token-file", tunnelFiles(layout).token];
}

// The address cloudflared prints on its own output. Its metrics port says it too, but any account
// of this computer can hold that port first and name an origin the server would then trust.
const QUICK_ADDRESS = /https:\/\/([a-z0-9-]+\.trycloudflare\.com)[\s|]/;

/**
 * Starts a temporary tunnel with no Cloudflare account (`trycloudflare.com`) and resolves its
 * address once Cloudflare assigned one. Its address changes on every start: for a first try only.
 * It leads to a loopback `port`, because cloudflared opens a temporary tunnel only with `--url`.
 */
export async function startQuickTunnel(bin: string, port: number) {
  const child = spawn(bin, ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`], {
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
  });
  const address = Promise.withResolvers<string>();
  const ended = new Promise<void>((done) => {
    const end = (why: string) => {
      address.reject(new Error(why));
      done();
    };
    child.once("error", (error) => end(error.message));
    child.once("close", (code) => end(`cloudflared exited with ${code ?? "a signal"}`));
  });
  let output = "";
  // Read on after the address too: cloudflared stops when nobody takes its log.
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    if (output.length < 64 << 10) output += chunk;
    const hostname = QUICK_ADDRESS.exec(output)?.[1];
    if (hostname) address.resolve(`https://${hostname}`);
  });
  const timer = setTimeout(
    () => address.reject(new Error("Cloudflare gave the temporary tunnel no address in a minute")),
    60_000,
  );
  try {
    return { url: await address.promise, child, ended };
  } catch (error) {
    child.kill();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
