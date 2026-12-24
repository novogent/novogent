import {
  type AccessPhase,
  type InstalledAccess as Installed,
  useAccessChange,
  useAccessNow,
  useAccessStatus,
  useRemoteAccess,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { Switch } from "@novogent/ui/components/switch";
import { createFileRoute } from "@tanstack/react-router";
import { Check, CircleAlert, Globe, TriangleAlert } from "lucide-react";

import { ChoiceList } from "@/components/choice-list";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { OwnerOnly } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, Notice } from "@/components/states";

export const Route = createFileRoute("/_auth/settings/remote-access")({
  component: RemoteAccessScreen,
});

/**
 * Remote access (plan 6.4, ADR-013): the owner sees how people reach this Novogent and switches it
 * to another way, as the installer's `novogent connect` does, without a terminal. The server sets
 * the way up step by step, saves it and restarts with it.
 */
function RemoteAccessScreen() {
  const { t, i18n } = useTranslation();
  const access = useAccessStatus();
  const status = useRemoteAccess();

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
  const { t } = useTranslation();
  const { kind, also } = useAccessNow(status);
  return (
    <ListGroup title={t("settings.remoteAccess.now")} footer={also}>
      <Row
        id="remote-access-now"
        icon={
          <Tile>
            <Globe />
          </Tile>
        }
        title={kind}
        wrap
        subtitle={<span className="[overflow-wrap:anywhere]">{status.url}</span>}
      />
    </ListGroup>
  );
}

function Change({ status }: { status: Installed }) {
  const { t } = useTranslation();
  const form = useAccessChange(status, typeof window === "undefined" ? "" : window.location.origin);
  const { phase, kind } = form;
  if (phase.name === "running") return <Progress phase={phase} onStop={form.stop} />;
  if (phase.name === "done") return <Finished phase={phase} onClose={form.close} />;

  return (
    <>
      <Current status={status} />
      <form
        id="remote-access-change"
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          form.apply();
        }}
      >
        <ChoiceList
          legend={t("settings.remoteAccess.choose")}
          value={kind}
          onChange={form.setKind}
          options={form.kinds}
        />

        {kind === "cloudflare-token" ? (
          <>
            <p className="px-1 text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
              {form.tokenSteps}
            </p>
            <Field
              label={t("settings.remoteAccess.token")}
              hint={t("settings.remoteAccess.tokenHint")}
              error={form.fieldProblem("token")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={form.token}
                  maxLength={4000}
                  onChange={(event) => form.setToken(event.target.value)}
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
            hint={form.hostnameHint}
            error={form.fieldProblem("hostname")}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={form.hostname}
                maxLength={253}
                onChange={(event) => form.setHostname(event.target.value)}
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
              error={form.fieldProblem("proxyUrl")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={form.proxyUrl}
                  maxLength={500}
                  onChange={(event) => form.setProxyUrl(event.target.value)}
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
                    checked={form.remote}
                    onCheckedChange={form.setRemote}
                    label={t("settings.remoteAccess.remoteProxy")}
                  />
                }
              />
            </ListGroup>
            {form.remote ? (
              <Field
                label={t("settings.remoteAccess.proxyAddress")}
                hint={t("settings.remoteAccess.proxyAddressHint")}
                error={form.fieldProblem("proxyAddress")}
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={form.proxyAddress}
                    maxLength={64}
                    onChange={(event) => form.setProxyAddress(event.target.value)}
                    aria-describedby={describedBy}
                    aria-invalid={invalid || undefined}
                  />
                )}
              </Field>
            ) : null}
          </>
        ) : null}

        {phase.stopped ? <Notice>{t("settings.remoteAccess.stopped")}</Notice> : null}
        {form.problem ? (
          <Notice
            tone="danger"
            icon={<CircleAlert />}
            action={
              form.replaceRecord ? (
                <Button variant="primary" size="sm" onClick={form.replaceRecord}>
                  {t("settings.remoteAccess.replaceRecord")}
                </Button>
              ) : undefined
            }
          >
            {form.problem}
          </Notice>
        ) : null}
        {form.leaving ? (
          <Notice tone="warning" icon={<TriangleAlert />}>
            <p>{t("settings.remoteAccess.leaving", form.leaving)}</p>
            <p className="mt-1">{t("settings.remoteAccess.passkeys")}</p>
          </Notice>
        ) : null}

        <Button variant="primary" size="form" type="submit" disabled={!form.canApply}>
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
  phase: Extract<AccessPhase, { name: "running" }>;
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
            className={buttonVariants({ variant: "primary", size: "form" })}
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
      <Button variant="secondary" size="form" onClick={onStop}>
        {t("settings.remoteAccess.stop")}
      </Button>
    </div>
  );
}

function Finished({
  phase,
  onClose,
}: {
  phase: Extract<AccessPhase, { name: "done" }>;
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
          <p className="px-1 text-footnote text-pretty text-ink-2">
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
        <a href={event.url} className={buttonVariants({ variant: "primary", size: "form" })}>
          {t("settings.remoteAccess.openNew", { address: event.url })}
        </a>
      ) : state !== "restarting" ? (
        <Button variant="primary" size="form" onClick={onClose}>
          {t("settings.remoteAccess.done")}
        </Button>
      ) : null}
    </div>
  );
}
