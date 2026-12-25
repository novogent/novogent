import { useBotPasswords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { MainAction } from "@novogent/ui/components/button";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, ShieldCheck } from "lucide-react";

import { BotGate } from "@/components/bot-page/rights";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { useShell } from "@/components/shell/shell-context";
import { AddPasswordForm } from "@/components/passwords/add-form";
import { BotKeys } from "@/components/passwords/keys";
import { PasswordList } from "@/components/passwords/password-list";
import { BotSignIns } from "@/components/passwords/sign-ins";
import { PasswordSources } from "@/components/passwords/sources";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";

type Search = { add?: true };

export const Route = createFileRoute("/_auth/bots/$botId/passwords")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    add: search.add === true || search.add === "true" ? true : undefined,
  }),
  component: PasswordsRoute,
});

function PasswordsRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  return (
    <BotGate botId={botId} need="manage" title={t("passwords.title")}>
      <PasswordsScreen />
    </BotGate>
  );
}

function PasswordsScreen() {
  const { botId } = Route.useParams();
  const { add } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { t } = useTranslation();
  const { name, others } = useBotOf(botId);
  const { roster } = useShell();
  const managed = new Set(roster.rows.filter((row) => row.can.manage).map((row) => row.id));
  const passwords = useBotPasswords({
    botId,
    name,
    others,
    onSaved: () => void navigate({ search: {} }),
  });
  const { overview, failure } = passwords;

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={3} />;
    if (overview.isError) {
      return (
        <LoadError
          botId={botId}
          message={t("passwords.loadError")}
          onRetry={() => void overview.refetch()}
        />
      );
    }
    if (!overview.data.available) return <Notice>{t("passwords.unavailable")}</Notice>;
    const { items, sources } = overview.data;

    if (add) {
      return (
        <>
          {failure ? (
            <div className="mb-4">
              <Notice tone="danger">{failure}</Notice>
            </div>
          ) : null}
          <AddPasswordForm
            name={name}
            others={others.filter((bot) => managed.has(bot.id))}
            saving={passwords.saving}
            onSave={passwords.save}
            onCancel={() => {
              passwords.clearFailure();
              void navigate({ search: {} });
            }}
          />
        </>
      );
    }

    return (
      <>
        {items.length === 0 ? (
          <EmptyState>{t("passwords.empty", { name })}</EmptyState>
        ) : (
          <PasswordList
            items={items}
            sourceNames={Object.fromEntries(sources.map((s) => [s.name, s.displayName]))}
            removing={passwords.removing}
            onRemove={passwords.remove}
          />
        )}
        <PasswordSources
          name={name}
          sources={roster.owner ? sources : []}
          busy={passwords.busySource}
          onEnable={passwords.enableSource}
          onLock={passwords.lockSource}
          onUnlock={passwords.unlockSource}
        />
      </>
    );
  };

  return (
    <BotSubpage
      botId={botId}
      title={t("passwords.title")}
      aside={
        overview.data?.available && !add ? (
          <MainAction
            data-action="add-password"
            onClick={() => void navigate({ search: { add: true } })}
            icon={<Plus aria-hidden />}
          >
            {t("passwords.add")}
          </MainAction>
        ) : undefined
      }
      intro={
        <>
          <p>{t("passwords.intro", { name })}</p>
          <p className="mt-3 flex gap-2 text-footnote text-ink-2">
            <ShieldCheck className="mt-px size-4 shrink-0 text-success" aria-hidden />
            <span>{t("passwords.privacy", { name })}</span>
          </p>
        </>
      }
    >
      {body()}
      {add ? null : (
        <>
          <BotSignIns botId={botId} name={name} />
          <BotKeys botId={botId} name={name} />
        </>
      )}
    </BotSubpage>
  );
}
