import type { HostedAccount, HostedApp } from "@novogent/api/schemas/hosted-apps";
import { START_APPS } from "@novogent/api/schemas/routine-starts";
import { useHostedApp, useHostedTools, useLearningOffer } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";

import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

import { ConnectionMark } from "./connection-mark";
import { TextField } from "./fields";
import { openSignInWindow } from "./sign-in-window";

/** One everyday app: who holds its data, its sign-in, its accounts and what a Bot can do with it. */
export function AppDetail({
  botId,
  name,
  app,
  accounts,
  canChange,
  direct,
}: {
  botId: string;
  name: string;
  app: HostedApp;
  accounts: HostedAccount[];
  /** Whether the person connects services; without it the page only shows the accounts. */
  canChange: boolean;
  /** Whether Novogent also connects this service straight to its maker, for one Bot. */
  direct: boolean;
}) {
  const { t } = useTranslation();
  const page = useHostedApp({ botId, app, accounts, openWindow: openSignInWindow });
  const connected = accounts.some((account) => account.state !== "waiting");

  return (
    <div className="animate-rise space-y-6">
      <div className="flex items-center gap-4 pt-2">
        <ConnectionMark name={app.name} size={64} />
        <div className="min-w-0">
          <h2 className="font-heading text-title">{app.name}</h2>
          <p className="mt-0.5 text-subhead text-ink-2">{app.description}</p>
        </div>
      </div>

      <Notice id="app-partner">{t("connections.apps.partner", { app: app.name })}</Notice>

      <SignInState app={app} page={page} />

      {accounts.length > 0 ? (
        <ListGroup
          title={t("connections.apps.accounts")}
          footer={t("connections.apps.sharing", { bots: page.sharing })}
        >
          {accounts.map((account) => (
            <Account key={account.id} account={account} page={page} canChange={canChange} />
          ))}
        </ListGroup>
      ) : null}

      <LearnOffer botId={botId} enabled={app.slug === START_APPS.mail && connected} />

      {!canChange ? (
        <Notice>{t("botPage.notGiven.change")}</Notice>
      ) : page.busy ? null : connected ? (
        <Another page={page} />
      ) : (
        <Button variant="primary" size="lg" data-action="app-sign-in" onClick={page.signIn}>
          {page.signInLabel}
        </Button>
      )}

      {canChange ? <Tools botId={botId} app={app} known={connected} /> : null}

      {canChange && direct ? (
        <div className="space-y-2 px-1">
          <p className="text-footnote text-pretty text-ink-2">
            {t("connections.apps.direct", { app: app.name, name })}
          </p>
          <Link
            to="/bots/$botId/connections"
            params={{ botId }}
            search={{ connection: app.slug }}
            className={buttonVariants({ size: "sm" })}
          >
            {t("connections.apps.directOpen")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/** Asks once, beside the reader's own mailbox, whether Bots may learn from it how they answer. */
function LearnOffer({ botId, enabled }: { botId: string; enabled: boolean }) {
  const { t } = useTranslation();
  const offer = useLearningOffer(botId, enabled);
  if (!offer) return null;
  return (
    <section className="card space-y-3 p-4" data-learn-offer>
      <div className="space-y-1">
        <h2 className="text-body font-medium">{t("readyJobs.style.offer.title")}</h2>
        <p className="text-subhead text-pretty text-ink-2">{t("readyJobs.style.offer.text")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/settings/writing" className={buttonVariants({ variant: "primary" })}>
          {t("readyJobs.style.offer.open")}
        </Link>
        <Button variant="quiet" busy={offer.declining} onClick={offer.decline}>
          {t("readyJobs.style.offer.notNow")}
        </Button>
      </div>
    </section>
  );
}

type Page = ReturnType<typeof useHostedApp>;

/** How the sign-in started here goes, announced as it changes. */
function SignInState({ app, page }: { app: HostedApp; page: Page }) {
  const { t } = useTranslation();
  const { attempt } = page;
  const box = (words: ReactNode, actions?: ReactNode) => (
    <div className="space-y-3 rounded-xl bg-accent-soft p-4" data-app-sign-in={attempt?.phase}>
      <p className="text-subhead text-pretty">{words}</p>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
  const cancel = <Button onClick={page.cancel}>{t("connections.detail.cancel")}</Button>;

  const body = () => {
    switch (attempt?.phase) {
      case undefined:
        return null;
      case "starting":
        return box(t("connections.apps.asking"));
      case "waiting":
        return attempt.url
          ? box(
              t("connections.apps.waiting"),
              <>
                <Button variant="primary" onClick={page.reopen}>
                  {t("connections.detail.openAgain")}
                </Button>
                {cancel}
              </>,
            )
          : box(t("connections.apps.asking"), cancel);
      case "blocked":
        return box(
          t("connections.detail.blocked"),
          <>
            <Button variant="primary" onClick={page.reopen}>
              {t("connections.detail.openSignIn")}
            </Button>
            {cancel}
          </>,
        );
      case "unknown":
        return box(
          t("connections.apps.unknown"),
          <>
            <Button variant="primary" busy={attempt.checking} onClick={page.checkAgain}>
              {t("connections.apps.checkAgain")}
            </Button>
            <Button onClick={page.clear}>{t("connections.apps.close")}</Button>
          </>,
        );
      case "connected":
        return box(t("connections.apps.done", { app: app.name }));
      case "cancelled":
        return box(t("connections.apps.cancelled"));
      case "failed":
        return <Notice tone="danger">{t("connections.apps.failed")}</Notice>;
      case "refused":
        return <Notice tone="danger">{page.refused(attempt.reason)}</Notice>;
    }
  };
  return (
    <div role="status" className="empty:hidden">
      {body()}
    </div>
  );
}

/** One account with its rename and its removal, which asks once: only a new sign-in undoes it. */
function Account({
  account,
  page,
  canChange,
}: {
  account: HostedAccount;
  page: Page;
  canChange: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<"rename" | "remove" | null>(null);
  const [text, setText] = useState("");
  const shown = page.nameOf(account);
  const about = page.aboutOf(account);
  const close = () => {
    setOpen(null);
    page.clearRename();
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (await page.rename(account, text)) close();
  };

  return (
    <li className="space-y-2 px-4 py-3 not-first:separator-t" data-app-account={account.id}>
      <p className="text-body font-medium break-words select-text">{shown}</p>
      {about ? (
        <p
          className={`text-footnote break-words ${account.state === "active" ? "text-ink-2" : "text-warning"}`}
        >
          {about}
        </p>
      ) : null}
      {!canChange ? null : open === "rename" ? (
        <form className="space-y-3 pt-1" onSubmit={(event) => void save(event)}>
          <TextField
            id={`rename-${account.id}`}
            label={t("connections.apps.name")}
            hint={t("connections.apps.nameHint")}
            error={page.renameProblem}
            value={text}
            onChange={setText}
            maxLength={32}
            autoComplete="off"
            autoFocus
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" busy={page.renaming}>
              {t("connections.apps.save")}
            </Button>
            <Button onClick={close}>{t("connections.detail.cancel")}</Button>
          </div>
        </form>
      ) : open === "remove" ? (
        <div className="space-y-2 pt-1" role="group">
          <p className="text-footnote text-pretty text-ink-2">{t("connections.apps.removeNote")}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={page.removing}
              onClick={() => page.remove(account, close)}
            >
              {t("connections.apps.removeConfirm")}
            </Button>
            <Button onClick={close} autoFocus>
              {t("connections.detail.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {account.state === "ended" ? (
            <Button size="sm" disabled={page.busy} onClick={() => page.signInAgain(account)}>
              {t("connections.detail.signInAgain")}
            </Button>
          ) : null}
          {account.state === "active" ? (
            <Button
              size="sm"
              aria-label={t("connections.apps.renameAccount", { account: shown })}
              onClick={() => {
                setText(account.name ?? "");
                setOpen("rename");
              }}
            >
              {t("connections.apps.rename")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="quietDanger"
            aria-label={t("connections.apps.removeAccount", { account: shown })}
            onClick={() => setOpen("remove")}
          >
            {t("connections.apps.remove")}
          </Button>
        </div>
      )}
    </li>
  );
}

/** One more account of the app, under a name, because the Bots tell the accounts apart by it. */
function Another({ page }: { page: Page }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  if (!open) {
    return (
      <Button data-action="app-another" onClick={() => setOpen(true)}>
        {t("connections.apps.another")}
      </Button>
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        setProblem(page.signInAs(text));
      }}
    >
      <TextField
        id="app-account-name"
        label={t("connections.apps.name")}
        hint={t("connections.apps.nameHint")}
        error={problem}
        value={text}
        onChange={setText}
        maxLength={32}
        autoComplete="off"
        autoFocus
      />
      <Button type="submit" variant="primary" size="lg">
        {page.signInLabel}
      </Button>
    </form>
  );
}

/** What a Bot can do with the app, read at once when it is connected and else on a press. */
function Tools({ botId, app, known }: { botId: string; app: HostedApp; known: boolean }) {
  const { t } = useTranslation();
  const [asked, setAsked] = useState(false);
  const tools = useHostedTools(botId, app.slug, known || asked);
  const title = t("connections.apps.can");

  if (!known && !asked) {
    return (
      <ListGroup title={title}>
        <ButtonRow
          id="app-tools"
          title={<span className="text-accent">{t("connections.apps.showCan")}</span>}
          onClick={() => setAsked(true)}
        />
      </ListGroup>
    );
  }
  if (tools.loading) {
    return (
      <section>
        <p role="status" className="px-1 pb-1.5 text-footnote text-ink-2">
          {t("connections.apps.asksCan", { app: app.name })}
        </p>
        <ListSkeleton rows={4} />
      </section>
    );
  }
  if (tools.failed || !tools.groups) {
    return (
      <LoadError
        message={t("connections.apps.canFailed", { app: app.name })}
        onRetry={tools.retry}
      />
    );
  }
  if (tools.groups.length === 0) {
    return <Notice>{t("connections.apps.canNothing", { app: app.name })}</Notice>;
  }
  return (
    <section className="space-y-4" aria-label={title} data-app-tools>
      <h2 className="px-1 text-body font-medium">{title}</h2>
      {tools.groups.map((group) => (
        <ListGroup
          key={group.does}
          title={t(`connections.apps.does.${group.does}`)}
          aside={<span className="tabular-nums">{group.tools.length}</span>}
        >
          {group.tools.map((tool) => (
            <Row
              key={tool.name}
              wrap
              title={tool.name}
              {...(tool.description ? { subtitle: tool.description } : {})}
            />
          ))}
        </ListGroup>
      ))}
    </section>
  );
}
