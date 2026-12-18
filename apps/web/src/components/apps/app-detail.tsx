import type { BotApp, CatalogApp } from "@novogent/api/schemas/apps";
import {
  APP_ROW_STATUS_KEYS,
  appName,
  appRowStatus,
  isSecureReturn,
  signInFailureKey,
  useAppConnect,
  type AppConnection,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { AppMark } from "./app-mark";
import { openSignInWindow } from "./sign-in-window";

/** One app on the Apps page: connect it, or manage it once the Bot has it. */
export function AppDetail({
  botId,
  name,
  app,
  entry,
  own,
  connection,
  others,
  onConnect,
  onReopen,
  onCancel,
  onToggle,
  onRemove,
}: {
  botId: string;
  name: string;
  app: string;
  entry: CatalogApp | undefined;
  own: BotApp | undefined;
  connection: AppConnection | undefined;
  others: { id: string; name: string }[];
  onConnect: (signIn: boolean) => void;
  onReopen: () => void;
  onCancel: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = appName(app);
  const signIn = own ? own.signIn === "browser" : entry?.signIn === "browser";
  const secure = isSecureReturn(window.location);
  const description = entry ? t(`apps.about.${entry.name}`, { defaultValue: "" }) : "";

  return (
    <div className="animate-rise">
      <div className="flex items-center gap-4 pt-2 pb-5">
        <AppMark name={app} size={64} />
        <div className="min-w-0">
          <h2 className="text-title">{label}</h2>
          {description ? (
            <p className="mt-0.5 text-subhead text-ink-2">{description}</p>
          ) : own?.host ? (
            <p className="mt-0.5 font-mono text-footnote text-ink-2 select-text">{own.host}</p>
          ) : null}
        </div>
      </div>

      <ConnectionNotice
        name={name}
        label={label}
        connection={connection}
        secure={secure}
        onReopen={onReopen}
        onCancel={onCancel}
      />

      {own ? (
        <Manage
          botId={botId}
          name={name}
          app={own}
          entry={entry}
          signingIn={connection?.phase === "signing-in" || connection?.phase === "blocked"}
          others={others}
          onSignInAgain={() => onConnect(true)}
          onToggle={onToggle}
          onRemove={onRemove}
        />
      ) : entry ? (
        <ConnectForm
          entry={entry}
          busy={
            connection?.phase === "adding" ||
            connection?.phase === "signing-in" ||
            connection?.phase === "blocked"
          }
          onConnect={() => onConnect(signIn)}
        />
      ) : null}
    </div>
  );
}

function ConnectionNotice({
  name,
  label,
  connection,
  secure,
  onReopen,
  onCancel,
}: {
  name: string;
  label: string;
  connection: AppConnection | undefined;
  secure: boolean;
  onReopen: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  if (!connection || connection.phase === "adding") return null;
  if (connection.phase === "connected") {
    return (
      <div className="mb-5" role="status">
        <Notice>{t("apps.detail.connected", { app: label, name })}</Notice>
      </div>
    );
  }
  if (connection.phase === "failed") {
    return (
      <div className="mb-5">
        <Notice tone="danger">{t(signInFailureKey(connection.reason, secure))}</Notice>
      </div>
    );
  }
  return (
    <div className="mb-5 space-y-3 rounded-xl bg-accent-soft p-4" role="status">
      <p className="text-subhead">
        {connection.phase === "blocked"
          ? t("apps.detail.blocked")
          : t("apps.detail.signingIn", { app: label })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={onReopen}>
          {connection.phase === "blocked"
            ? t("apps.detail.openSignIn")
            : t("apps.detail.openAgain")}
        </Button>
        <Button onClick={onCancel}>{t("apps.detail.cancel")}</Button>
      </div>
    </div>
  );
}

function ConnectForm({
  entry,
  busy,
  onConnect,
}: {
  entry: CatalogApp;
  busy: boolean;
  onConnect: () => void;
}) {
  const { t } = useTranslation();
  const label = appName(entry.name);
  return (
    <div className="space-y-4">
      <p className="text-subhead text-ink-2">
        {entry.signIn === "browser"
          ? t("apps.detail.signInNote", { app: label })
          : t("apps.detail.openNote", { app: label })}
      </p>
      <Button variant="primary" size="lg" disabled={busy} onClick={onConnect}>
        {busy ? t("apps.connecting") : t("apps.connectApp", { app: label })}
      </Button>
    </div>
  );
}

function Manage({
  botId,
  name,
  app,
  entry,
  signingIn,
  others,
  onSignInAgain,
  onToggle,
  onRemove,
}: {
  botId: string;
  name: string;
  app: BotApp;
  entry: CatalogApp | undefined;
  signingIn: boolean;
  others: { id: string; name: string }[];
  onSignInAgain: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = appName(app.name);
  const check = useMutation(orpc.apps.health.mutationOptions());
  const status = appRowStatus(app, check.isPending ? "checking" : check.data?.health, signingIn);

  if (app.managed) {
    return <Notice>{t("apps.detail.managed")}</Notice>;
  }

  return (
    <>
      <ListGroup>
        <Row
          wrap
          title={t("apps.switchLabel", { app: label, name })}
          subtitle={t(APP_ROW_STATUS_KEYS[status])}
          trailing={
            <Switch
              checked={app.enabled}
              onCheckedChange={onToggle}
              label={t("apps.switchLabel", { app: label, name })}
            />
          }
        />
        <ButtonRow
          title={
            <span className="text-accent">
              {check.isPending ? t("apps.detail.checking") : t("apps.detail.check")}
            </span>
          }
          disabled={check.isPending || !app.enabled}
          onClick={() => check.mutate({ botId, app: app.name })}
        />
        {app.signIn === "browser" ? (
          <ButtonRow
            title={<span className="text-accent">{t("apps.detail.signInAgain")}</span>}
            disabled={signingIn}
            onClick={onSignInAgain}
          />
        ) : null}
      </ListGroup>
      <p className="mt-2 min-h-5 px-4 text-footnote text-ink-2" aria-live="polite">
        {check.data?.health === "ok"
          ? t("apps.detail.checkOk", { count: check.data.tools })
          : check.data?.health === "signin"
            ? t("apps.detail.checkSignIn", { app: label })
            : check.data?.health === "down" || check.isError
              ? t("apps.detail.checkDown", { app: label })
              : null}
      </p>

      {others.length > 0 ? (
        <div className="mt-8">
          <ListGroup title={t("apps.detail.alsoFor")} footer={t("apps.detail.alsoForNote")}>
            {others.map((other) => (
              <AlsoFor key={other.id} bot={other} app={app.name} entry={entry} />
            ))}
          </ListGroup>
        </div>
      ) : null}

      <Button variant="quietDanger" size="lg" onClick={onRemove} className="mt-8">
        {t("apps.detail.remove", { name })}
      </Button>
    </>
  );
}

/** One more Bot in "Also for": adds the app there in a tap; each Bot signs in on its own. */
function AlsoFor({
  bot,
  app,
  entry,
}: {
  bot: { id: string; name: string };
  app: string;
  entry: CatalogApp | undefined;
}) {
  const { t } = useTranslation();
  const label = appName(app);
  const summary = useQuery({
    ...orpc.apps.summary.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const flow = useAppConnect({
    client,
    botId: bot.id,
    returnOrigin: window.location.origin,
    onChange: () => void summary.refetch(),
  });
  const has = summary.data?.available === true && summary.data.names.includes(app);
  const connection = flow.connections[app];
  const busy =
    connection?.phase === "adding" ||
    connection?.phase === "signing-in" ||
    connection?.phase === "blocked";

  return (
    <li className="flex min-h-13 items-center gap-3 py-1 ps-4 pe-2 not-first:separator-t">
      <span className="min-w-0 flex-1 truncate text-body">{bot.name}</span>
      {connection?.phase === "failed" ? (
        <span className="text-footnote text-danger">{t("apps.card.failed")}</span>
      ) : null}
      {has || connection?.phase === "connected" ? (
        <span className="px-3 text-footnote text-ink-2">
          {t("apps.detail.added", { name: bot.name })}
        </span>
      ) : !entry ? (
        <Link
          to="/bots/$botId/apps"
          params={{ botId: bot.id }}
          search={{ app }}
          className={buttonVariants({ size: "sm" })}
        >
          {t("apps.detail.addTo", { name: bot.name })}
        </Link>
      ) : (
        <Button
          size="sm"
          disabled={busy || summary.isPending}
          onClick={() =>
            void flow.connect(
              app,
              entry.signIn === "browser"
                ? openSignInWindow(t("apps.detail.opening", { app: label }))
                : null,
            )
          }
        >
          {busy ? t("apps.connecting") : t("apps.detail.addTo", { name: bot.name })}
        </Button>
      )}
    </li>
  );
}
