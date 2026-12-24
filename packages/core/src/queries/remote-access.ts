import type {
  AccessChangeEvent,
  AccessChoice,
  AccessKind,
  AccessProblem,
  AccessStep,
  RemoteAccess,
} from "@novogent/api/schemas/remote-access";
import { joinList, useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { hostOf } from "../server-address.ts";
import { useApi } from "./api.ts";
import { useAccessStatus } from "./settings.ts";

// How people reach this Novogent, and switching it to another way without a terminal.

export type InstalledAccess = Extract<RemoteAccess, { installed: true }>;

const KINDS: readonly AccessKind[] = [
  "local",
  "lan",
  "cloudflare",
  "cloudflare-token",
  "tailscale",
  "proxy",
];

/** The translation key of each way of access; `cloudflare-token` is not a key's shape. */
const KEY = {
  local: "local",
  lan: "lan",
  cloudflare: "cloudflare",
  "cloudflare-token": "cloudflareToken",
  tailscale: "tailscale",
  proxy: "proxy",
} as const satisfies Record<AccessKind, string>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How long a restart gets before the page says it takes longer than it should. */
const RESTART_TRIES = 60;
const RESTART_POLL_MS = 1_500;

const originOf = (text: string) => {
  const typed = text.trim();
  if (!URL.canParse(typed)) return null;
  const url = new URL(typed);
  return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
};

/** How people reach this server now, for its owner. */
export function useRemoteAccess() {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  return useQuery({
    ...orpc.remoteAccess.status.queryOptions(),
    enabled: owner,
    retry: 1,
    meta: { ownErrorState: true },
  });
}

/** The way in use, in words, and the other addresses the server answers at. */
export function useAccessNow(status: InstalledAccess) {
  const { t, i18n } = useTranslation();
  const others = status.addresses.filter((address) => address !== status.url);
  return {
    kind: t(`settings.remoteAccess.kinds.${KEY[status.kind]}`),
    also:
      others.length > 0
        ? t("settings.remoteAccess.alsoAt", { addresses: joinList(others, i18n.language) })
        : undefined,
  };
}

/** Where people would open Novogent after switching to `choice`, the address on this computer last. */
function addressesAfter(status: InstalledAccess, choice: AccessChoice | null): string[] {
  const loopback = [`http://localhost:${status.port}`, `http://127.0.0.1:${status.port}`];
  if (!choice) return loopback;
  switch (choice.kind) {
    case "local":
      return loopback;
    case "lan":
      return status.lan ? [status.lan, ...loopback] : loopback;
    case "cloudflare":
    case "cloudflare-token":
      return [`https://${choice.hostname.trim().toLowerCase()}`, ...loopback];
    case "tailscale":
      return status.tailnetName ? [`https://${status.tailnetName}`, ...loopback] : loopback;
    case "proxy":
      return [originOf(choice.url) ?? "", ...loopback];
  }
}

/** The problems their own field shows; any other is told above the button. */
const FIELD_PROBLEMS = ["hostname", "token", "proxyUrl", "proxyAddress"] as const;
type FieldProblem = (typeof FIELD_PROBLEMS)[number];
const isFieldProblem = (problem: AccessProblem): problem is FieldProblem =>
  FIELD_PROBLEMS.some((field) => field === problem);

type Done = Extract<AccessChangeEvent, { type: "done" }>;
export type AccessPhase =
  | { name: "form"; problem: AccessProblem | null; stopped: boolean }
  | { name: "running"; steps: AccessStep[]; signIn: string | null }
  | {
      name: "done";
      event: Done;
      state: "restarting" | "back" | "elsewhere" | "later" | "timeout";
    };

const FORM: AccessPhase = { name: "form", problem: null, stopped: false };

/**
 * Switching the way of access: the choice with what it needs, then the server setting it up step
 * by step, saving it and restarting with it. `here` is the address this app reached the server at,
 * which a change may take away.
 */
export function useAccessChange(status: InstalledAccess, here: string) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<AccessKind>(status.kind);
  const [hostname, setHostname] = useState(
    status.kind === "cloudflare" || status.kind === "cloudflare-token" ? hostOf(status.url) : "",
  );
  const [token, setToken] = useState("");
  const [proxyUrl, setProxyUrl] = useState(status.kind === "proxy" ? status.url : "");
  const [remote, setRemote] = useState(false);
  const [proxyAddress, setProxyAddress] = useState("");
  const [phase, setPhase] = useState<AccessPhase>(FORM);
  const running = useRef<AbortController | null>(null);

  // Leaving the page stops a change that has not been saved yet.
  useEffect(() => () => running.current?.abort(), []);

  const choice = ((): AccessChoice | null => {
    switch (kind) {
      case "local":
        return { kind };
      case "lan":
        return status.lan ? { kind } : null;
      case "cloudflare":
        return hostname.trim() ? { kind, hostname, overwriteDns: false } : null;
      case "cloudflare-token":
        return hostname.trim() && token.trim() ? { kind, hostname, token } : null;
      case "tailscale":
        return status.tailscale === "ready" ? { kind } : null;
      case "proxy":
        return proxyUrl.trim() && (!remote || proxyAddress.trim())
          ? { kind, url: proxyUrl, remote: remote ? proxyAddress : null }
          : null;
    }
  })();
  const next = addressesAfter(status, choice);
  const leaves =
    choice !== null && !next.includes(here) && !(kind === "lan" && status.kind === "lan");

  const finish = async (event: Done) => {
    if (!event.restarts) return setPhase({ name: "done", event, state: "later" });
    if (!event.addresses.includes(here))
      return setPhase({ name: "done", event, state: "elsewhere" });
    setPhase({ name: "done", event, state: "restarting" });
    await sleep(2_000);
    for (let left = RESTART_TRIES; left > 0; left -= 1) {
      const now = await client.remoteAccess.status().catch(() => null);
      if (now?.installed && now.startedAt > status.startedAt) {
        setPhase({ name: "done", event, state: "back" });
        await queryClient.invalidateQueries();
        return;
      }
      await sleep(RESTART_POLL_MS);
    }
    setPhase({ name: "done", event, state: "timeout" });
  };

  const apply = async (chosen: AccessChoice) => {
    const controller = new AbortController();
    running.current = controller;
    setPhase({ name: "running", steps: [], signIn: null });
    let problem: AccessProblem = "failed";
    try {
      const stream = await client.remoteAccess.change(chosen, { signal: controller.signal });
      for await (const event of stream) {
        if (event.type === "step")
          setPhase((now) =>
            now.name === "running" ? { ...now, steps: [...now.steps, event.step] } : now,
          );
        else if (event.type === "signIn")
          setPhase((now) => (now.name === "running" ? { ...now, signIn: event.url } : now));
        else if (event.type === "done") {
          running.current = null;
          setToken("");
          return void (await finish(event));
        } else {
          problem = event.problem;
          break;
        }
      }
    } catch {
      // The stream broke: the server went away or the person stopped it.
    }
    running.current = null;
    setPhase({
      name: "form",
      problem: controller.signal.aborted ? null : problem,
      stopped: controller.signal.aborted,
    });
  };

  const hint = (option: AccessKind): string => {
    switch (option) {
      case "local":
        return t("settings.remoteAccess.hints.local", {
          address: `http://localhost:${status.port}`,
        });
      case "lan":
        return status.lan
          ? t("settings.remoteAccess.hints.lan", { address: status.lan })
          : t("settings.remoteAccess.hints.lanNone");
      case "cloudflare":
        return t("settings.remoteAccess.hints.cloudflare");
      case "cloudflare-token":
        return t("settings.remoteAccess.hints.cloudflareToken");
      case "tailscale":
        return status.tailscale === "ready"
          ? t("settings.remoteAccess.hints.tailscaleReady", { name: status.tailnetName ?? "" })
          : status.tailscale === "stopped"
            ? t("settings.remoteAccess.hints.tailscaleStopped")
            : t("settings.remoteAccess.hints.tailscaleMissing");
      case "proxy":
        return t("settings.remoteAccess.hints.proxy");
    }
  };

  const problem = phase.name === "form" ? phase.problem : null;
  return {
    phase,
    kind,
    setKind: (value: AccessKind) => {
      setKind(value);
      setPhase(FORM);
    },
    kinds: KINDS.map((option) => ({
      value: option,
      label: t(`settings.remoteAccess.kinds.${KEY[option]}`),
      hint: hint(option),
    })),
    hostname,
    setHostname,
    hostnameHint:
      kind === "cloudflare"
        ? `${t("settings.remoteAccess.hostnameHint")} ${t(
            status.cloudflareSignedIn
              ? "settings.remoteAccess.signedIn"
              : "settings.remoteAccess.signInFirst",
          )}`
        : t("settings.remoteAccess.hostnameHint"),
    token,
    setToken,
    tokenSteps: status.socket
      ? t("settings.remoteAccess.tokenStepsSocket", { socket: status.socket })
      : t("settings.remoteAccess.tokenSteps", { port: status.port }),
    proxyUrl,
    setProxyUrl,
    remote,
    setRemote,
    proxyAddress,
    setProxyAddress,
    fieldProblem: (field: FieldProblem) =>
      problem === field ? t(`settings.remoteAccess.problems.${field}`) : null,
    /** A problem no field shows. */
    problem:
      problem && !isFieldProblem(problem)
        ? t(`settings.remoteAccess.problems.${problem}`, { host: hostname.trim() })
        : null,
    /** Points a DNS record that names another place here, once the owner says so. */
    replaceRecord:
      problem === "recordExists" && choice?.kind === "cloudflare"
        ? () => void apply({ ...choice, overwriteDns: true })
        : null,
    /** The change takes the address this app is on away: where it opens next, to say so first. */
    leaving: leaves ? { address: here, next: next[0] ?? "", port: status.port } : null,
    canApply: choice !== null,
    apply: () => {
      if (choice) void apply(choice);
    },
    stop: () => running.current?.abort(),
    close: () => {
      setPhase(FORM);
      void queryClient.invalidateQueries({ queryKey: orpc.remoteAccess.key() });
    },
  };
}
