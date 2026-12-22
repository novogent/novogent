import type { NewPassword, PasswordFailure } from "@novogent/api/schemas/passwords";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotGate } from "@/components/bot-page/rights";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { useShell } from "@/components/shell/shell-context";
import { AddPasswordForm } from "@/components/passwords/add-form";
import { BotKeys } from "@/components/passwords/keys";
import { PasswordList } from "@/components/passwords/password-list";
import { PasswordSources } from "@/components/passwords/sources";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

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
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { name, others } = useBotOf(botId);
  const { roster } = useShell();
  const managed = new Set(roster.rows.filter((row) => row.can.manage).map((row) => row.id));
  const overview = useQuery({
    ...orpc.passwords.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.passwords.overview.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.passwords.summary.key() }),
    ]);
  const [failure, setFailure] = useState<PasswordFailure | null>(null);
  const [busySource, setBusySource] = useState<string | null>(null);
  const nameOf = (id: string) =>
    id === botId ? name : (others.find((bot) => bot.id === id)?.name ?? id);
  const list = (ids: string[]) =>
    new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(ids.map(nameOf));

  const save = useMutation(
    orpc.passwords.add.mutationOptions({
      onMutate: () => setFailure(null),
      onSuccess: (result) => {
        void refresh();
        if (result.saved.length === 0) {
          setFailure(result.failed[0]?.reason ?? "failed");
          return;
        }
        void navigate({ search: {} });
        toast(
          result.failed.length === 0
            ? t("passwords.form.saved", { names: list(result.saved) })
            : t("passwords.form.partlySaved", {
                saved: list(result.saved),
                failed: list(result.failed.map((entry) => entry.botId)),
              }),
        );
      },
      onError: () => setFailure("failed"),
    }),
  );
  const remove = useMutation(
    orpc.passwords.remove.mutationOptions({
      onSuccess: (result, input) => {
        void refresh();
        const label =
          (overview.data?.available ? overview.data.items : []).find((item) => item.id === input.id)
            ?.label ?? "";
        if (result.ok || result.reason === "not_found") {
          toast(t("passwords.removed", { label }));
        } else {
          toast.error(t("passwords.removeFailed"));
        }
      },
      onError: () => toast.error(t("passwords.removeFailed")),
    }),
  );

  const sourceChange = async (source: string, run: () => Promise<{ ok: boolean }>) => {
    setBusySource(source);
    try {
      const result = await run();
      if (!result.ok) toast.error(t("passwords.failure.failed"));
    } catch {
      toast.error(t("passwords.failure.failed"));
    } finally {
      setBusySource(null);
      void refresh();
    }
  };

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
              <Notice tone="danger">{t(`passwords.failure.${failure}`)}</Notice>
            </div>
          ) : null}
          <AddPasswordForm
            name={name}
            others={others.filter((bot) => managed.has(bot.id))}
            saving={save.isPending}
            onSave={(item: NewPassword, alsoFor: string[]) => save.mutate({ botId, alsoFor, item })}
            onCancel={() => {
              setFailure(null);
              void navigate({ search: {} });
            }}
          />
        </>
      );
    }

    return (
      <>
        <Button
          variant="primary"
          size="lg"
          data-action="add-password"
          onClick={() => void navigate({ search: { add: true } })}
          icon={<Plus aria-hidden />}
        >
          {t("passwords.add")}
        </Button>
        {items.length === 0 ? (
          <EmptyState>{t("passwords.empty", { name })}</EmptyState>
        ) : (
          <PasswordList
            items={items}
            sourceNames={Object.fromEntries(sources.map((s) => [s.name, s.displayName]))}
            removing={remove.isPending ? (remove.variables?.id ?? null) : null}
            onRemove={(item) => remove.mutate({ botId, id: item.id })}
          />
        )}
        <PasswordSources
          name={name}
          sources={roster.canMake ? sources : []}
          busy={busySource}
          onEnable={(source, enabled) =>
            void sourceChange(source, () => client.passwords.setSource({ botId, source, enabled }))
          }
          onLock={(source) =>
            void sourceChange(source, () => client.passwords.lock({ botId, source }))
          }
          onUnlock={async (source, password) => {
            setBusySource(source);
            try {
              const result = await client.passwords.unlock({ botId, source, password });
              return result.ok ? null : result.reason;
            } catch {
              return "failed";
            } finally {
              setBusySource(null);
              void refresh();
            }
          }}
        />
      </>
    );
  };

  return (
    <BotSubpage
      botId={botId}
      title={t("passwords.title")}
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
      {add ? null : <BotKeys botId={botId} name={name} />}
    </BotSubpage>
  );
}
