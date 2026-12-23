import type { BotConnection, CatalogConnection } from "@novogent/api/schemas/connections";
import {
  CONNECTION_ROW_STATUS_KEYS,
  connectionName,
  connectionRowStatus,
  isSecureReturn,
  signInFailureKey,
  useConnect,
  type ConnectionAttempt,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { ConnectionMark } from "./connection-mark";
import { ConnectionTools } from "./connection-tools";
import { openSignInWindow } from "./sign-in-window";

/** One connection on the Connections page: connect it, or manage it once the Bot has it. */
export function ConnectionDetail({
  botId,
  name,
  connection,
  entry,
  own,
  canChange,
  attempt,
  others,
  onConnect,
  onReopen,
  onCancel,
  onToggle,
  onRemove,
}: {
  botId: string;
  name: string;
  connection: string;
  entry: CatalogConnection | undefined;
  own: BotConnection | undefined;
  /** Whether the person connects services; without it the page shows and checks the connection. */
  canChange: boolean;
  attempt: ConnectionAttempt | undefined;
  others: { id: string; name: string }[];
  onConnect: (signIn: boolean) => void;
  onReopen: () => void;
  onCancel: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = connectionName(connection);
  const signIn = own ? own.signIn === "browser" : entry?.signIn === "browser";
  const secure = isSecureReturn(window.location);
  const description = entry ? t(`connections.about.${entry.name}`, { defaultValue: "" }) : "";

  return (
    <div className="animate-rise">
      <div className="flex items-center gap-4 pt-2 pb-5">
        <ConnectionMark name={connection} size={64} />
        <div className="min-w-0">
          <h2 className="text-title">{label}</h2>
          {description ? (
            <p className="mt-0.5 text-subhead text-ink-2">{description}</p>
          ) : own?.host ? (
            <p className="mt-0.5 font-mono text-footnote text-ink-2 select-text">{own.host}</p>
          ) : null}
        </div>
      </div>

      <AttemptNotice
        name={name}
        label={label}
        attempt={attempt}
        secure={secure}
        onReopen={onReopen}
        onCancel={onCancel}
      />

      {own ? (
        <Manage
          botId={botId}
          name={name}
          connection={own}
          canChange={canChange}
          entry={entry}
          signingIn={attempt?.phase === "signing-in" || attempt?.phase === "blocked"}
          others={others}
          onSignInAgain={() => onConnect(true)}
          onToggle={onToggle}
          onRemove={onRemove}
        />
      ) : !canChange ? (
        <Notice>{t("botPage.notGiven.change")}</Notice>
      ) : entry ? (
        <ConnectForm
          entry={entry}
          busy={
            attempt?.phase === "adding" ||
            attempt?.phase === "signing-in" ||
            attempt?.phase === "blocked"
          }
          onConnect={() => onConnect(signIn)}
        />
      ) : null}
    </div>
  );
}

function AttemptNotice({
  name,
  label,
  attempt,
  secure,
  onReopen,
  onCancel,
}: {
  name: string;
  label: string;
  attempt: ConnectionAttempt | undefined;
  secure: boolean;
  onReopen: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  if (!attempt || attempt.phase === "adding") return null;
  if (attempt.phase === "connected") {
    return (
      <div className="mb-5" role="status">
        <Notice>{t("connections.detail.connected", { service: label, name })}</Notice>
      </div>
    );
  }
  if (attempt.phase === "failed") {
    return (
      <div className="mb-5">
        <Notice tone="danger">{t(signInFailureKey(attempt.reason, secure))}</Notice>
      </div>
    );
  }
  return (
    <div className="mb-5 space-y-3 rounded-xl bg-accent-soft p-4" role="status">
      <p className="text-subhead">
        {attempt.phase === "blocked"
          ? t("connections.detail.blocked")
          : t("connections.detail.signingIn", { service: label })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={onReopen}>
          {attempt.phase === "blocked"
            ? t("connections.detail.openSignIn")
            : t("connections.detail.openAgain")}
        </Button>
        <Button onClick={onCancel}>{t("connections.detail.cancel")}</Button>
      </div>
    </div>
  );
}

function ConnectForm({
  entry,
  busy,
  onConnect,
}: {
  entry: CatalogConnection;
  busy: boolean;
  onConnect: () => void;
}) {
  const { t } = useTranslation();
  const label = connectionName(entry.name);
  return (
    <div className="space-y-4">
      <p className="text-subhead text-ink-2">
        {entry.signIn === "browser"
          ? t("connections.detail.signInNote", { service: label })
          : t("connections.detail.openNote", { service: label })}
      </p>
      <Button variant="primary" size="lg" disabled={busy} onClick={onConnect}>
        {busy ? t("connections.connecting") : t("connections.connectService", { service: label })}
      </Button>
    </div>
  );
}

function Manage({
  botId,
  name,
  connection,
  canChange,
  entry,
  signingIn,
  others,
  onSignInAgain,
  onToggle,
  onRemove,
}: {
  botId: string;
  name: string;
  connection: BotConnection;
  canChange: boolean;
  entry: CatalogConnection | undefined;
  signingIn: boolean;
  others: { id: string; name: string }[];
  onSignInAgain: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = connectionName(connection.name);
  const check = useMutation(orpc.connections.health.mutationOptions());
  const status = connectionRowStatus(
    connection,
    check.isPending ? "checking" : check.data?.health,
    signingIn,
  );

  const tools = connection.enabled ? (
    <div className="mt-8">
      <ConnectionTools
        botId={botId}
        name={name}
        connection={connection.name}
        canChange={canChange}
      />
    </div>
  ) : null;

  if (connection.managed) {
    return (
      <>
        <Notice>{t("connections.detail.managed")}</Notice>
        {tools}
      </>
    );
  }

  return (
    <>
      <ListGroup>
        <Row
          wrap
          title={t("connections.switchLabel", { service: label, name })}
          subtitle={t(CONNECTION_ROW_STATUS_KEYS[status])}
          trailing={
            <Switch
              disabled={!canChange}
              checked={connection.enabled}
              onCheckedChange={onToggle}
              label={t("connections.switchLabel", { service: label, name })}
            />
          }
        />
        <ButtonRow
          title={
            <span className="text-accent">
              {check.isPending ? t("connections.detail.checking") : t("connections.detail.check")}
            </span>
          }
          disabled={check.isPending || !connection.enabled}
          onClick={() => check.mutate({ botId, connection: connection.name })}
        />
        {canChange && connection.signIn === "browser" ? (
          <ButtonRow
            title={<span className="text-accent">{t("connections.detail.signInAgain")}</span>}
            disabled={signingIn}
            onClick={onSignInAgain}
          />
        ) : null}
      </ListGroup>
      <p className="mt-2 min-h-5 px-4 text-footnote text-ink-2" aria-live="polite">
        {check.data?.health === "ok"
          ? t("connections.detail.checkOk", { count: check.data.tools })
          : check.data?.health === "signin"
            ? t("connections.detail.checkSignIn", { service: label })
            : check.data?.health === "down" || check.isError
              ? t("connections.detail.checkDown", { service: label })
              : null}
      </p>

      {tools}

      {canChange && others.length > 0 ? (
        <div className="mt-8">
          <ListGroup
            title={t("connections.detail.alsoFor")}
            footer={t("connections.detail.alsoForNote")}
          >
            {others.map((other) => (
              <AlsoFor key={other.id} bot={other} connection={connection.name} entry={entry} />
            ))}
          </ListGroup>
        </div>
      ) : null}

      {canChange ? (
        <Button variant="quietDanger" size="lg" onClick={onRemove} className="mt-8">
          {t("connections.detail.remove", { name })}
        </Button>
      ) : (
        <p className="px-4 text-footnote text-ink-2">{t("botPage.notGiven.change")}</p>
      )}
    </>
  );
}

/** One more Bot in "Also for": adds the connection there in a tap; each Bot signs in on its own. */
function AlsoFor({
  bot,
  connection,
  entry,
}: {
  bot: { id: string; name: string };
  connection: string;
  entry: CatalogConnection | undefined;
}) {
  const { t } = useTranslation();
  const label = connectionName(connection);
  const summary = useQuery({
    ...orpc.connections.summary.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const flow = useConnect({
    client,
    botId: bot.id,
    returnOrigin: window.location.origin,
    onChange: () => void summary.refetch(),
  });
  const has = summary.data?.available === true && summary.data.names.includes(connection);
  const attempt = flow.attempts[connection];
  const busy =
    attempt?.phase === "adding" || attempt?.phase === "signing-in" || attempt?.phase === "blocked";

  return (
    <li className="flex min-h-13 items-center gap-3 py-1 ps-4 pe-2 not-first:separator-t">
      <span className="min-w-0 flex-1 truncate text-body">{bot.name}</span>
      {attempt?.phase === "failed" ? (
        <span className="text-footnote text-danger">{t("connections.card.failed")}</span>
      ) : null}
      {has || attempt?.phase === "connected" ? (
        <span className="px-3 text-footnote text-ink-2">
          {t("connections.detail.added", { name: bot.name })}
        </span>
      ) : !entry ? (
        <Link
          to="/bots/$botId/connections"
          params={{ botId: bot.id }}
          search={{ connection }}
          className={buttonVariants({ size: "sm" })}
        >
          {t("connections.detail.addTo", { name: bot.name })}
        </Link>
      ) : (
        <Button
          size="sm"
          disabled={busy || summary.isPending}
          onClick={() =>
            void flow.connect(
              connection,
              entry.signIn === "browser"
                ? openSignInWindow(t("connections.detail.opening", { service: label }))
                : null,
            )
          }
        >
          {busy ? t("connections.connecting") : t("connections.detail.addTo", { name: bot.name })}
        </Button>
      )}
    </li>
  );
}
