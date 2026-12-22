import type {
  AccessChangeEvent,
  AccessChoice,
  AccessKind,
  AccessProblem,
  AccessStep,
  RemoteAccess,
} from "@novogent/api/schemas/remote-access";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, CircleAlert, Globe, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ChoiceList } from "@/components/choice-list";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { OwnerOnly } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/remote-access")({
  component: RemoteAccessScreen,
});

type Installed = Extract<RemoteAccess, { installed: true }>;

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

/** The host of an https address on a domain, for the field a Cloudflare tunnel starts with. */
const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
};

const originOf = (text: string) => {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
};

type Phase =
  | { name: "form"; problem: AccessProblem | null; stopped: boolean }
  | { name: "running"; steps: AccessStep[]; signIn: string | null }
  | {
      name: "done";
      event: Extract<AccessChangeEvent, { type: "done" }>;
      state: "restarting" | "back" | "elsewhere" | "later" | "timeout";
    };

/**
 * Remote access (plan 6.4, ADR-013): the owner sees how people reach this Novogent and switches it
 * to another way, as the installer's `novogent connect` does, without a terminal. The server sets
 * the way up step by step, saves it and restarts with it.
 */
function RemoteAccessScreen() {
  const { t, i18n } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const status = useQuery({
    ...orpc.remoteAccess.status.queryOptions(),
    enabled: owner,
    retry: 1,
    meta: { ownErrorState: true },
  });

  return (
    <SettingsPage title={t("settings.remoteAccess.title")} intro={t("settings.remoteAccess.intro")}>
      <OwnerOnly access={access} status={status}>
        {(data) =>
          data.installed ? (
            <Change status={data} />
          ) : (
            <EmptyState
              art={
                <Tile>
                  <Globe />
                </Tile>
              }
            >
              <p>{t("settings.remoteAccess.notInstalled")}</p>
              <p className="mt-1 [overflow-wrap:anywhere]">
                {t("settings.remoteAccess.answersAt", {
                  addresses: joinList(data.addresses, i18n.language),
                })}
              </p>
            </EmptyState>
          )
        }
      </OwnerOnly>
    </SettingsPage>
  );
}

function Current({ status }: { status: Installed }) {
  const { t, i18n } = useTranslation();
  const others = status.addresses.filter((address) => address !== status.url);
  return (
    <ListGroup
      title={t("settings.remoteAccess.now")}
      footer={
        others.length > 0
          ? t("settings.remoteAccess.alsoAt", { addresses: joinList(others, i18n.language) })
          : undefined
      }
    >
      <Row
        id="remote-access-now"
        icon={
          <Tile>
            <Globe />
          </Tile>
        }
        title={t(`settings.remoteAccess.kinds.${KEY[status.kind]}`)}
        wrap
        subtitle={<span className="[overflow-wrap:anywhere]">{status.url}</span>}
      />
    </ListGroup>
  );
}

/** Where people would open Novogent after switching to `choice`, the address on this computer last. */
function addressesAfter(status: Installed, choice: AccessChoice | null): string[] {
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

function Change({ status }: { status: Installed }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<AccessKind>(status.kind);
  const [hostname, setHostname] = useState(
    status.kind === "cloudflare" || status.kind === "cloudflare-token" ? hostOf(status.url) : "",
  );
  const [token, setToken] = useState("");
  const [proxyUrl, setProxyUrl] = useState(status.kind === "proxy" ? status.url : "");
  const [remote, setRemote] = useState(false);
  const [proxyAddress, setProxyAddress] = useState("");
  const [phase, setPhase] = useState<Phase>({ name: "form", problem: null, stopped: false });
  const running = useRef<AbortController | null>(null);

  // Leaving the page stops a change that has not been saved yet.
  useEffect(() => () => running.current?.abort(), []);

  const here = typeof window === "undefined" ? "" : window.location.origin;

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

  const finish = async (event: Extract<AccessChangeEvent, { type: "done" }>) => {
    if (!event.restarts) return setPhase({ name: "done", event, state: "later" });
    if (!event.addresses.includes(here))
      return setPhase({ name: "done", event, state: "elsewhere" });
    setPhase({ name: "done", event, state: "restarting" });
    const deadline = Date.now() + 90_000;
    await sleep(2_000);
    while (Date.now() < deadline) {
      const now = await client.remoteAccess.status().catch(() => null);
      if (now?.installed && now.startedAt > status.startedAt) {
        setPhase({ name: "done", event, state: "back" });
        await queryClient.invalidateQueries();
        return;
      }
      await sleep(1_500);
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

  if (phase.name === "running")
    return <Progress phase={phase} onStop={() => running.current?.abort()} />;
  if (phase.name === "done")
    return (
      <Finished
        phase={phase}
        onClose={() => {
          setPhase({ name: "form", problem: null, stopped: false });
          void queryClient.invalidateQueries({ queryKey: orpc.remoteAccess.key() });
        }}
      />
    );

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

  const problem = phase.problem;
  const fieldProblem = (field: (typeof FIELD_PROBLEMS)[number]) =>
    problem === field ? t(`settings.remoteAccess.problems.${field}`) : null;

  return (
    <>
      <Current status={status} />
      <form
        id="remote-access-change"
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (choice) void apply(choice);
        }}
      >
        <ChoiceList<AccessKind>
          legend={t("settings.remoteAccess.choose")}
          value={kind}
          onChange={(value) => {
            setKind(value);
            setPhase({ name: "form", problem: null, stopped: false });
          }}
          options={KINDS.map((option) => ({
            value: option,
            label: t(`settings.remoteAccess.kinds.${KEY[option]}`),
            hint: hint(option),
          }))}
        />

        {kind === "cloudflare-token" ? (
          <>
            <p className="px-4 text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
              {status.socket
                ? t("settings.remoteAccess.tokenStepsSocket", { socket: status.socket })
                : t("settings.remoteAccess.tokenSteps", { port: status.port })}
            </p>
            <Field
              label={t("settings.remoteAccess.token")}
              hint={t("settings.remoteAccess.tokenHint")}
              error={fieldProblem("token")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={token}
                  maxLength={4000}
                  onChange={(event) => setToken(event.target.value)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                />
              )}
            </Field>
          </>
        ) : null}

        {kind === "cloudflare" || kind === "cloudflare-token" ? (
          <Field
            label={t("settings.remoteAccess.hostname")}
            hint={
              kind === "cloudflare"
                ? `${t("settings.remoteAccess.hostnameHint")} ${t(
                    status.cloudflareSignedIn
                      ? "settings.remoteAccess.signedIn"
                      : "settings.remoteAccess.signInFirst",
                  )}`
                : t("settings.remoteAccess.hostnameHint")
            }
            error={fieldProblem("hostname")}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={hostname}
                maxLength={253}
                onChange={(event) => setHostname(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
              />
            )}
          </Field>
        ) : null}

        {kind === "proxy" ? (
          <>
            <Field
              label={t("settings.remoteAccess.proxyUrl")}
              hint={t("settings.remoteAccess.proxyUrlHint")}
              error={fieldProblem("proxyUrl")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={proxyUrl}
                  maxLength={500}
                  onChange={(event) => setProxyUrl(event.target.value)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                />
              )}
            </Field>
            <ListGroup footer={t("settings.remoteAccess.remoteProxyHint")}>
              <Row
                title={t("settings.remoteAccess.remoteProxy")}
                wrap
                trailing={
                  <Switch
                    checked={remote}
                    onCheckedChange={setRemote}
                    label={t("settings.remoteAccess.remoteProxy")}
                  />
                }
              />
            </ListGroup>
            {remote ? (
              <Field
                label={t("settings.remoteAccess.proxyAddress")}
                hint={t("settings.remoteAccess.proxyAddressHint")}
                error={fieldProblem("proxyAddress")}
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={proxyAddress}
                    maxLength={64}
                    onChange={(event) => setProxyAddress(event.target.value)}
                    aria-describedby={describedBy}
                    aria-invalid={invalid || undefined}
                  />
                )}
              </Field>
            ) : null}
          </>
        ) : null}

        {phase.stopped ? <Notice>{t("settings.remoteAccess.stopped")}</Notice> : null}
        {problem && !FIELD_PROBLEMS.some((field) => field === problem) ? (
          <Notice
            tone="danger"
            icon={<CircleAlert />}
            action={
              problem === "recordExists" && choice?.kind === "cloudflare" ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void apply({ ...choice, overwriteDns: true })}
                >
                  {t("settings.remoteAccess.replaceRecord")}
                </Button>
              ) : undefined
            }
          >
            {t(`settings.remoteAccess.problems.${problem}`, { host: hostname.trim() })}
          </Notice>
        ) : null}
        {leaves ? (
          <Notice tone="warning" icon={<TriangleAlert />}>
            <p>
              {t("settings.remoteAccess.leaving", {
                address: here,
                next: next[0],
                port: status.port,
              })}
            </p>
            <p className="mt-1">{t("settings.remoteAccess.passkeys")}</p>
          </Notice>
        ) : null}

        <Button variant="primary" size="lg" type="submit" disabled={!choice}>
          {t("settings.remoteAccess.apply")}
        </Button>
      </form>
    </>
  );
}

function Progress({
  phase,
  onStop,
}: {
  phase: Extract<Phase, { name: "running" }>;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const current = phase.steps.at(-1);
  return (
    <div id="remote-access-progress" className="space-y-5">
      <ListGroup>
        {phase.steps.length === 0 ? (
          <Row icon={<Spinner />} title={t("settings.remoteAccess.starting")} />
        ) : (
          phase.steps.map((step, index) => (
            <Row
              key={`${step}-${index}`}
              icon={
                index === phase.steps.length - 1 ? (
                  <Spinner />
                ) : (
                  <Check aria-hidden className="size-4.5 text-success" />
                )
              }
              title={t(`settings.remoteAccess.steps.${step}`)}
            />
          ))
        )}
      </ListGroup>
      {current === "signIn" && phase.signIn ? (
        <section
          aria-labelledby="remote-access-sign-in"
          aria-live="polite"
          className="space-y-3 card px-4 py-4"
        >
          <h2 id="remote-access-sign-in" className="text-body font-semibold">
            {t("settings.remoteAccess.signInTitle")}
          </h2>
          <p className="text-subhead text-pretty text-ink-2">
            {t("settings.remoteAccess.signInBody")}
          </p>
          <a
            href={phase.signIn}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "primary", size: "lg" })}
          >
            {t("settings.remoteAccess.signInOpen")}
          </a>
        </section>
      ) : null}
      <p role="status" className="sr-only">
        {current
          ? t(`settings.remoteAccess.steps.${current}`)
          : t("settings.remoteAccess.applying")}
      </p>
      <Button variant="secondary" size="lg" onClick={onStop}>
        {t("settings.remoteAccess.stop")}
      </Button>
    </div>
  );
}

function Finished({
  phase,
  onClose,
}: {
  phase: Extract<Phase, { name: "done" }>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { event, state } = phase;
  return (
    <div id="remote-access-done" className="space-y-5">
      {state === "restarting" ? (
        <Notice icon={<Spinner />} role="status">
          {t("settings.remoteAccess.restarting")}
        </Notice>
      ) : state === "back" ? (
        <Notice icon={<Check className="text-success" />} role="status">
          {t("settings.remoteAccess.back", { address: event.url })}
        </Notice>
      ) : state === "elsewhere" ? (
        <Notice tone="warning" icon={<TriangleAlert />} role="status">
          <p>{t("settings.remoteAccess.elsewhere")}</p>
          <p className="mt-1">{t("settings.remoteAccess.passkeys")}</p>
        </Notice>
      ) : state === "later" ? (
        <Notice icon={<Check className="text-success" />} role="status">
          {t("settings.remoteAccess.later")}
        </Notice>
      ) : (
        <Notice tone="warning" icon={<TriangleAlert />} role="status">
          {t("settings.remoteAccess.timeout")}
        </Notice>
      )}

      {event.proxy ? (
        <section className="space-y-2">
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("settings.remoteAccess.proxySettings", { folder: event.proxy.folder })}
          </p>
          <div className="rounded-xl bg-sunken ring-[0.5px] ring-line">
            <pre className="overflow-x-auto px-3.5 py-2.5 font-mono text-footnote leading-[1.6] whitespace-pre-wrap break-all">
              {event.proxy.caddyfile}
            </pre>
          </div>
        </section>
      ) : null}

      {state === "elsewhere" ? (
        <a href={event.url} className={buttonVariants({ variant: "primary", size: "lg" })}>
          {t("settings.remoteAccess.openNew", { address: event.url })}
        </a>
      ) : state !== "restarting" ? (
        <Button variant="primary" size="lg" onClick={onClose}>
          {t("settings.remoteAccess.done")}
        </Button>
      ) : null}
    </div>
  );
}
