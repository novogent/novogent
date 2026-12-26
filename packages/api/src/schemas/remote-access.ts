import { z } from "zod";

import { secret } from "./secret.ts";

/** The ways people reach an installation, as the installer sets them up (plan 6.4). */
export const accessKindSchema = z.enum([
  "local",
  "lan",
  "cloudflare",
  "cloudflare-token",
  "tailscale",
  "proxy",
]);
export type AccessKind = z.infer<typeof accessKindSchema>;

/**
 * How people reach this Novogent now, and what the machine has for the other ways. Not installed:
 * the server runs without the installer (a container, development) and its address is set there.
 */
export const remoteAccessSchema = z.discriminatedUnion("installed", [
  z.object({ installed: z.literal(false), addresses: z.array(z.string()) }),
  z.object({
    installed: z.literal(true),
    kind: accessKindSchema,
    /** The address people open. */
    url: z.string(),
    /** Every address the server answers at now, `url` first. */
    addresses: z.array(z.string()),
    port: z.number().int(),
    /**
     * The path of the Unix socket a tunnel reaches the server through (`unix:<path>` in Cloudflare),
     * which no other account of the machine can answer on; null where the tunnel uses the port.
     */
    socket: z.string().nullable(),
    /** A service runs the server, so a change applies by itself; otherwise at the next start. */
    restarts: z.boolean(),
    /** The address the local network would give, or null when the machine has none. */
    lan: z.string().nullable(),
    tailscale: z.enum(["missing", "stopped", "ready"]),
    /** The machine's name on the tailnet while Tailscale is connected. */
    tailnetName: z.string().nullable(),
    /** The machine signed in to Cloudflare before, so a tunnel needs no sign-in now. */
    cloudflareSignedIn: z.boolean(),
    /** When this server process started, so a client sees the restart a change asks for. */
    startedAt: z.date(),
  }),
]);
export type RemoteAccess = z.infer<typeof remoteAccessSchema>;

const hostname = z.string().trim().toLowerCase().min(1).max(253);

/** A way of access with what it needs; the installer checks each answer's form. */
export const accessChoiceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("local") }),
  z.object({ kind: z.literal("lan") }),
  z.object({
    kind: z.literal("cloudflare"),
    hostname,
    /** Points a DNS record that already names another place at the tunnel. */
    overwriteDns: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("cloudflare-token"),
    hostname,
    token: secret(z.string().trim().min(1).max(4000)),
  }),
  z.object({ kind: z.literal("tailscale") }),
  z.object({
    kind: z.literal("proxy"),
    url: z.string().trim().min(1).max(500),
    /**
     * The proxy's own IP address when it runs on another machine, null on this one. The server then
     * listens on the network and believes only that address about who is visiting.
     */
    remote: z.string().trim().min(1).max(64).nullable(),
  }),
]);
export type AccessChoice = z.infer<typeof accessChoiceSchema>;

/** Why a change did not happen; nothing changed when one of these ends it. */
export const accessProblemSchema = z.enum([
  "busy",
  "notInstalled",
  "hostname",
  "token",
  "proxyUrl",
  "proxyAddress",
  "noLanAddress",
  "download",
  "signIn",
  "tunnel",
  "recordExists",
  "route",
  "tailscaleMissing",
  "tailscaleStopped",
  "tailscaleServe",
  "addressUsed",
  "failed",
]);
export type AccessProblem = z.infer<typeof accessProblemSchema>;

export const accessStepSchema = z.enum(["download", "signIn", "tunnel", "route", "serve"]);
export type AccessStep = z.infer<typeof accessStepSchema>;

/** What a change reports as it goes; it ends with `done` or `failed`. */
export const accessChangeEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("step"), step: accessStepSchema }),
  /** Cloudflare's sign-in page, which the person opens on any device to let the tunnel in. */
  z.object({ type: z.literal("signIn"), url: z.url({ protocol: /^https$/ }) }),
  z.object({ type: z.literal("failed"), problem: accessProblemSchema }),
  z.object({
    type: z.literal("done"),
    /** The address people open from now on. */
    url: z.string(),
    /** Every address the server answers at after the change. */
    addresses: z.array(z.string()),
    /** The server restarts with the change now; otherwise at its next start. */
    restarts: z.boolean(),
    /** The settings for the company's own reverse proxy, saved in `folder`. */
    proxy: z.object({ folder: z.string(), caddyfile: z.string() }).nullable(),
  }),
]);
export type AccessChangeEvent = z.infer<typeof accessChangeEventSchema>;
