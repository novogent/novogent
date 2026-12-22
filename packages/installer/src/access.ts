import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { hostname } from "node:os";
import { join } from "node:path";

import { lanAddresses, detectTailscale } from "./detect/network";
import { serverSocket, type Layout } from "./layout";
import { run } from "./run";
import type { Access } from "./state";
import {
  connectorCommand,
  createTunnel,
  downloadCloudflared,
  findCloudflared,
  login,
  originCert,
  routeDns,
  writeToken,
  writeTunnelConfig,
} from "./steps/cloudflare";
import type { Translate } from "./strings";
import type { Ui } from "./ui";
import { localOrigin, occupiedHosts } from "./workspaces";

export type AccessKind = Access["kind"];

export interface AccessFlags {
  access?: string;
  hostname?: string;
  url?: string;
  /** The address of a reverse proxy on another machine; the server then listens beyond loopback. */
  remoteProxy?: string;
  overwriteDns?: boolean;
}

/** A way of access with every answer it needs, from the person's questions or the app's form. */
export type AccessChoice =
  | { kind: "local" }
  | { kind: "lan" }
  | { kind: "cloudflare"; hostname: string; overwriteDns?: boolean }
  | { kind: "cloudflare-token"; hostname: string; token: string }
  | { kind: "tailscale" }
  /** `remote`: the proxy's own address when it runs on another machine. */
  | { kind: "proxy"; url: string; remote: string | null };

/** What the server's environment and the tunnel's service become for a way of access. */
export interface AccessPlan {
  access: Access;
  /** `HOST`: loopback unless something on another machine must reach the server directly. */
  host: string;
  /** The address people open and the first one the server trusts. */
  url: string;
  /** More addresses the server answers at. */
  trusted: string[];
  /** `TRUSTED_PROXIES`: the proxy on another machine that names each visitor. */
  proxyAddress?: string;
  /** The connector's command line, when the access needs one running. */
  connector: string[] | null;
  /** The reverse proxy's settings, written to `folder`, for the person to put in their proxy. */
  proxy?: { folder: string; caddyfile: string };
}

/** Why a way of access could not be set up; `detail` is the tool's own words, for a log. */
export type AccessProblem =
  | "addressUsed"
  | "hostname"
  | "token"
  | "proxyUrl"
  | "proxyAddress"
  | "noLanAddress"
  | "download"
  | "signIn"
  | "tunnel"
  | "recordExists"
  | "route"
  | "tailscaleMissing"
  | "tailscaleStopped"
  | "tailscaleServe";

export class AccessError extends Error {
  override name = "AccessError";
  constructor(
    readonly problem: AccessProblem,
    readonly detail = "",
  ) {
    super(detail ? `${problem}: ${detail}` : problem);
  }
}

/** The long steps of setting up access. */
export type AccessStep = "download" | "tunnel" | "route" | "serve";

/** What setting up access needs from whoever runs it: the terminal, or the server for the app. */
export interface AccessRun {
  layout: Layout;
  port: number;
  /** Signs this machine in to Cloudflare with the cloudflared at `bin`; whether that finished. */
  signIn: (bin: string) => Promise<boolean>;
  /** Runs one long step and shows it while it runs. */
  step: <T>(step: AccessStep, work: () => Promise<T>) => Promise<T>;
}

const KINDS: AccessKind[] = [
  "local",
  "lan",
  "cloudflare",
  "cloudflare-token",
  "tailscale",
  "proxy",
];
export const isAccessKind = (value: unknown): value is AccessKind =>
  typeof value === "string" && (KINDS as string[]).includes(value);

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
// A dashboard tunnel's token is base64 of its account, tunnel and secret: one long word.
const TUNNEL_TOKEN = /^[A-Za-z0-9+/=_-]{51,4000}$/;

const isHostname = (text: string) => HOSTNAME.test(text.trim());
const isTunnelToken = (text: string) => TUNNEL_TOKEN.test(text.trim());

/** The origin of an http(s) address, or null. */
function originOf(text: string): string | null {
  try {
    const parsed = new URL(text.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.origin : null;
  } catch {
    return null;
  }
}

const tunnelName = (host: string) =>
  `novogent-${host.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`.slice(0, 60);

const failure = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function cloudflared(context: AccessRun): Promise<string> {
  return (
    findCloudflared(context.layout) ??
    context.step("download", () =>
      downloadCloudflared(context.layout).catch((error: unknown) => {
        throw new AccessError("download", failure(error));
      }),
    )
  );
}

/**
 * Sets up a way of access and says what the server needs for it. Each step can be run again: a
 * signed-in Cloudflare account, an existing tunnel and an existing DNS record are reused.
 */
export async function planAccess(choice: AccessChoice, context: AccessRun): Promise<AccessPlan> {
  const { layout, port } = context;
  const local = localOrigin(layout, port);
  const checkHost = (hostname: string) => {
    if (occupiedHosts(layout).has(hostname.toLowerCase())) throw new AccessError("addressUsed");
  };

  switch (choice.kind) {
    case "local":
      return { access: choice, host: "127.0.0.1", url: local, trusted: [], connector: null };

    case "lan": {
      const addresses = lanAddresses();
      const first = addresses[0];
      if (!first) throw new AccessError("noLanAddress");
      const url = `http://${first.address}:${port}`;
      const trusted = [
        local,
        ...addresses.slice(1).map((entry) => `http://${entry.address}:${port}`),
        `http://${hostname().toLowerCase()}.local:${port}`,
      ];
      for (const address of [url, ...trusted.slice(1)]) checkHost(new URL(address).hostname);
      return {
        access: { kind: "lan", address: url },
        host: "0.0.0.0",
        url,
        trusted,
        connector: null,
      };
    }

    case "cloudflare": {
      if (!isHostname(choice.hostname)) throw new AccessError("hostname");
      const host = choice.hostname.trim().toLowerCase();
      checkHost(host);
      const bin = await cloudflared(context);
      if (!existsSync(originCert()) && !((await context.signIn(bin)) && existsSync(originCert())))
        throw new AccessError("signIn");
      const tunnel = await context.step("tunnel", () =>
        createTunnel(bin, layout, tunnelName(host)).catch((error: unknown) => {
          throw new AccessError("tunnel", failure(error));
        }),
      );
      const routed = await context.step("route", () =>
        routeDns(bin, tunnel.id, host, choice.overwriteDns ?? false),
      );
      if (!routed.ok)
        throw new AccessError(
          /already exists|record with that host/i.test(routed.stderr) ? "recordExists" : "route",
          routed.stderr.trim(),
        );
      writeTunnelConfig(layout, tunnel.id, host, port);
      return {
        access: {
          kind: "cloudflare",
          url: `https://${host}`,
          tunnelId: tunnel.id,
          tunnelName: tunnel.name,
        },
        host: "127.0.0.1",
        url: `https://${host}`,
        trusted: [local],
        connector: connectorCommand(bin, layout, "config"),
      };
    }

    case "cloudflare-token": {
      if (!isHostname(choice.hostname)) throw new AccessError("hostname");
      if (!isTunnelToken(choice.token)) throw new AccessError("token");
      const host = choice.hostname.trim().toLowerCase();
      checkHost(host);
      const bin = await cloudflared(context);
      writeToken(layout, choice.token);
      return {
        access: { kind: "cloudflare-token", url: `https://${host}` },
        host: "127.0.0.1",
        url: `https://${host}`,
        trusted: [local],
        connector: connectorCommand(bin, layout, "token"),
      };
    }

    case "tailscale": {
      const status = await detectTailscale();
      if (!status.installed) throw new AccessError("tailscaleMissing");
      if (!status.running || !status.dnsName) throw new AccessError("tailscaleStopped");
      checkHost(status.dnsName);
      // Tailscale's own HTTPS proxy: it keeps serving across restarts and needs no service of ours.
      const served = await context.step("serve", () =>
        run("tailscale", tailscaleServe(port), { timeoutMs: 60_000 }),
      );
      if (!served.ok)
        throw new AccessError("tailscaleServe", (served.stderr || served.stdout).trim());
      const url = `https://${status.dnsName}`;
      return {
        access: { kind: "tailscale", url },
        host: "127.0.0.1",
        url,
        trusted: [local],
        connector: null,
      };
    }

    case "proxy": {
      const url = originOf(choice.url);
      if (!url) throw new AccessError("proxyUrl");
      const proxyAddress = choice.remote?.trim();
      if (proxyAddress !== undefined && !isIP(proxyAddress)) throw new AccessError("proxyAddress");
      checkHost(new URL(url).hostname);
      const folder = join(layout.home, "proxy");
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const target = proxyAddress ? `<this-machine-address>:${port}` : `127.0.0.1:${port}`;
      const host = new URL(url).host;
      writeFileSync(join(folder, "Caddyfile"), caddyfile(host, target));
      writeFileSync(join(folder, "nginx.conf"), nginxConf(host, target));
      return {
        access: { kind: "proxy", url },
        host: proxyAddress ? "0.0.0.0" : "127.0.0.1",
        ...(proxyAddress ? { proxyAddress } : {}),
        url,
        trusted: [local],
        connector: null,
        proxy: { folder, caddyfile: caddyfile(host, target) },
      };
    }
  }
}

export async function chooseAccess(
  ui: Ui,
  flags: AccessFlags,
  current?: Access,
): Promise<AccessKind> {
  const { t } = ui;
  if (isAccessKind(flags.access)) return flags.access;
  const tailscale = await detectTailscale();
  const lan = lanAddresses()[0];
  return ui.select<AccessKind>(
    t("access.question"),
    [
      { value: "local", label: t("access.local.label"), hint: t("access.local.hint") },
      {
        value: "lan",
        label: t("access.lan.label"),
        hint: lan ? t("access.lan.hint", { address: lan.address }) : t("access.lan.none"),
      },
      {
        value: "cloudflare",
        label: t("access.cloudflare.label"),
        hint: t("access.cloudflare.hint"),
      },
      {
        value: "cloudflare-token",
        label: t("access.cloudflareToken.label"),
        hint: t("access.cloudflareToken.hint"),
      },
      {
        value: "tailscale",
        label: t("access.tailscale.label"),
        hint: tailscale.running
          ? t("access.tailscale.ready", { name: tailscale.dnsName ?? "" })
          : tailscale.installed
            ? t("access.tailscale.stopped")
            : t("access.tailscale.missing"),
      },
      { value: "proxy", label: t("access.proxy.label"), hint: t("access.proxy.hint") },
    ],
    current?.kind ?? "local",
  );
}

async function askHostname(ui: Ui, flags: AccessFlags, initial?: string): Promise<string> {
  const value = await ui.text(ui.t("access.cloudflare.hostname"), {
    ...((flags.hostname ?? initial) ? { initial: flags.hostname ?? initial } : {}),
    placeholder: "novogent.example.com",
    validate: (text) => (isHostname(text) ? undefined : ui.t("access.invalidHostname")),
  });
  return value.trim().toLowerCase();
}

/** Asks what the chosen way of access needs: an address on the domain, a token, the proxy's address. */
async function askChoice(
  ui: Ui,
  kind: AccessKind,
  context: { layout: Layout; port: number; flags: AccessFlags; current?: Access },
): Promise<AccessChoice> {
  const { t } = ui;
  const { flags, current } = context;
  switch (kind) {
    case "local":
    case "lan":
    case "tailscale":
      return { kind };
    case "cloudflare": {
      const previous = current?.kind === "cloudflare" ? new URL(current.url).host : undefined;
      return {
        kind,
        hostname: await askHostname(ui, flags, previous),
        overwriteDns: flags.overwriteDns ?? false,
      };
    }
    case "cloudflare-token": {
      const socket = serverSocket(context.layout);
      const service = socket ? `unix:${socket}` : `http://127.0.0.1:${context.port}`;
      ui.note(t("access.cloudflareToken.steps", { service }), t("access.cloudflareToken.label"));
      const token =
        process.env.NOVOGENT_TUNNEL_TOKEN ??
        (await ui.secret(t("access.cloudflareToken.token"), (text) =>
          isTunnelToken(text) ? undefined : t("access.cloudflareToken.invalid"),
        ));
      return { kind, token, hostname: await askHostname(ui, flags) };
    }
    case "proxy": {
      const previous = current?.kind === "proxy" ? current.url : undefined;
      const url = await ui.text(t("access.proxy.url"), {
        ...((flags.url ?? previous) ? { initial: flags.url ?? previous } : {}),
        placeholder: "https://novogent.example.com",
        validate: (text) => (originOf(text) ? undefined : t("access.proxy.invalid")),
      });
      const remote =
        flags.remoteProxy ??
        ((await ui.confirm(t("access.proxy.remote"), false))
          ? await ui.text(t("access.proxy.address"), {
              placeholder: "192.168.1.10",
              validate: (text) =>
                isIP(text.trim()) ? undefined : t("access.proxy.invalidAddress"),
            })
          : null);
      return { kind, url, remote };
    }
  }
}

const PROBLEM_TEXT = {
  addressUsed: "access.addressUsed",
  hostname: "access.invalidHostname",
  token: "access.cloudflareToken.invalid",
  proxyUrl: "access.proxy.invalid",
  proxyAddress: "access.proxy.invalidAddress",
  noLanAddress: "access.lan.none",
  download: "access.cloudflare.downloadFailed",
  signIn: "access.cloudflare.loginFailed",
  tunnel: "access.cloudflare.tunnelFailed",
  recordExists: "access.cloudflare.routeFailed",
  route: "access.cloudflare.routeFailed",
  tailscaleMissing: "access.tailscale.missing",
  tailscaleStopped: "access.tailscale.stopped",
  tailscaleServe: "access.tailscale.serveFailed",
} as const satisfies Record<AccessProblem, string>;

/** A problem in the person's words, with the tool's own words under it for the terminal. */
export const problemText = (t: Translate, error: AccessError) =>
  [t(PROBLEM_TEXT[error.problem]), error.detail].filter(Boolean).join("\n");

const STEP_TEXT = {
  download: "access.cloudflare.downloading",
  tunnel: "access.cloudflare.creating",
  route: "access.cloudflare.routing",
  serve: "access.tailscale.serving",
} as const satisfies Record<AccessStep, string>;

/**
 * Asks what the chosen way of access needs, sets it up and says what the server needs for it; a
 * DNS record that points elsewhere is replaced only when the person agrees.
 */
export async function applyAccess(
  ui: Ui,
  kind: AccessKind,
  context: { layout: Layout; port: number; flags: AccessFlags; current?: Access },
): Promise<AccessPlan> {
  const { t } = ui;
  const choice = await askChoice(ui, kind, context);
  const runner: AccessRun = {
    layout: context.layout,
    port: context.port,
    step: (step, work) => ui.task(t(STEP_TEXT[step]), work),
    signIn: async (bin) => {
      if (!ui.attended) throw new Error(t("access.cloudflare.needsLogin"));
      ui.info(t("access.cloudflare.loginNote"));
      return (await login(ui.attach, bin)) === 0;
    },
  };
  let plan: AccessPlan;
  try {
    plan = await planAccess(choice, runner);
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    const replace =
      error.problem === "recordExists" &&
      choice.kind === "cloudflare" &&
      (await ui.confirm(t("access.cloudflare.recordExists", { host: choice.hostname }), false));
    if (!replace) throw new Error(problemText(t, error), { cause: error });
    plan = await planAccess({ ...choice, overwriteDns: true }, runner).catch((again: unknown) => {
      throw again instanceof AccessError
        ? new Error(problemText(t, again), { cause: again })
        : again;
    });
  }
  if (plan.access.kind === "lan") ui.warn(t("access.lan.passkeys"));
  if (plan.proxy)
    ui.note(plan.proxy.caddyfile, t("access.proxy.snippet", { folder: plan.proxy.folder }));
  return plan;
}

/** Tailscale forwards by port alone here: over a Unix socket it hides the address people opened. */
export const tailscaleServe = (port: number) => [
  "serve",
  "--bg",
  "--https=443",
  `http://127.0.0.1:${port}`,
];
export const TAILSCALE_OFF = ["serve", "--https=443", "off"];

/** Undoes what an access set up outside Novogent's own folder: Tailscale keeps serving otherwise. */
export async function releaseAccess(previous: Access): Promise<void> {
  if (previous.kind === "tailscale") await run("tailscale", TAILSCALE_OFF, { timeoutMs: 30_000 });
}

export const caddyfile = (host: string, target: string) =>
  `${host} {\n\treverse_proxy ${target}\n}\n`;

export const nginxConf = (host: string, target: string) =>
  [
    "server {",
    `    server_name ${host};`,
    "    # listen 443 ssl; and the certificate lines your setup uses",
    "    client_max_body_size 300m;",
    "    location / {",
    `        proxy_pass http://${target};`,
    "        proxy_http_version 1.1;",
    "        proxy_set_header Upgrade $http_upgrade;",
    '        proxy_set_header Connection "upgrade";',
    "        proxy_set_header Host $host;",
    "        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
    "        proxy_set_header X-Forwarded-Proto $scheme;",
    "        proxy_buffering off;",
    "        proxy_read_timeout 1h;",
    "    }",
    "}",
    "",
  ].join("\n");
