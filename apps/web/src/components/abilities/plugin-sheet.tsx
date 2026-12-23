import type { BotPlugin, PluginKey } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { SecretField } from "@/components/connections/fields";
import { orpc } from "@/utils/orpc";

import { usePluginUpdate } from "./use-plugin-update";

/** One installed plugin for an owner: its update with what it answers, its keys, its removal. */
export function PluginSheet({
  botId,
  name,
  plugin,
  update,
  onClose,
}: {
  botId: string;
  name: string;
  plugin: BotPlugin;
  /** Its newer version, when there is one; null when the catalog does not number it. */
  update: { version: string | null } | undefined;
  onClose: () => void;
}) {
  const title = readableName(plugin.name);
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} title={title}>
      <div className="space-y-6 pb-1" data-plugin-sheet={plugin.name}>
        {plugin.description ? (
          <p className="text-subhead text-pretty text-ink-2">{plugin.description}</p>
        ) : null}
        <UpdatePart botId={botId} name={name} plugin={plugin} update={update} title={title} />
        <PluginKeys botId={botId} plugin={plugin.name} />
        <RemovePart botId={botId} name={name} plugin={plugin} title={title} onClose={onClose} />
      </div>
    </Sheet>
  );
}

function UpdatePart({
  botId,
  name,
  plugin,
  update,
  title,
}: {
  botId: string;
  name: string;
  plugin: BotPlugin;
  update: { version: string | null } | undefined;
  title: string;
}) {
  const { t } = useTranslation();
  const updating = usePluginUpdate(botId);
  const result = updating.results?.[0];
  const waits = result?.state === "adds" || result?.state === "caution" ? result.state : null;

  if (result?.state === "updated" || result?.state === "current")
    return (
      <p role="status" className="flex items-center gap-1.5 text-subhead text-ink-2">
        <Check className="size-4 shrink-0 text-success" aria-hidden />
        {t(`abilities.plugins.${result.state}`, { plugin: title })}
      </p>
    );
  if (!update && !result && !updating.failed) return null;
  const failed = updating.failed || result?.state === "failed" || result?.state === "review";
  return (
    <section className="space-y-3">
      {waits || result?.state === "refused" ? (
        <div role="alert" className="rounded-xl bg-fill-1 px-4 py-3">
          <p className="flex gap-1.5 text-subhead text-pretty">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            {t(`abilities.plugins.${result?.state ?? "refused"}`, { name })}
          </p>
          <ul
            lang="en"
            className="mt-1.5 flex flex-col gap-1 text-footnote text-ink-2 [overflow-wrap:anywhere]"
          >
            {result?.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : failed ? (
        <div role="alert" className="text-footnote text-pretty text-danger">
          <p>{t("abilities.plugins.updateFailed", { plugin: title })}</p>
          {result?.notes.map((note) => (
            <p key={note} lang="en" className="[overflow-wrap:anywhere] text-ink-2">
              {note}
            </p>
          ))}
        </div>
      ) : null}
      {result?.state === "refused" ? null : (
        <Button
          variant="primary"
          data-action="update-plugin"
          busy={updating.running}
          onClick={() => updating.run({ name: plugin.name, ...(waits ? { accept: waits } : {}) })}
        >
          {updating.running
            ? t("abilities.plugins.updating")
            : waits
              ? t("abilities.plugins.updateAnyway")
              : update?.version
                ? t("abilities.plugins.updateTo", { version: update.version })
                : t("abilities.plugins.update")}
        </Button>
      )}
    </section>
  );
}

/** The keys an installed plugin reads, each saved or with a field to add it. */
export function PluginKeys({ botId, plugin }: { botId: string; plugin: string }) {
  const { t } = useTranslation();
  const keys = useQuery({
    ...orpc.abilities.pluginKeys.queryOptions({ input: { botId, name: plugin } }),
    meta: { ownErrorState: true },
  });
  if (keys.isError)
    return <p className="text-footnote text-ink-2">{t("abilities.plugins.keysFailed")}</p>;
  if (!keys.data || keys.data.length === 0) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-subhead font-medium">{t("abilities.plugins.keys")}</h3>
      {keys.data.map((key) => (
        <KeyField key={key.name} botId={botId} plugin={plugin} item={key} />
      ))}
    </section>
  );
}

function KeyField({ botId, plugin, item }: { botId: string; plugin: string; item: PluginKey }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const save = useMutation(
    orpc.abilities.savePluginKey.mutationOptions({
      onSuccess: () => {
        setValue("");
        void queryClient.invalidateQueries({ queryKey: orpc.abilities.pluginKeys.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.passwords.keys.key() });
        toast(t("abilities.plugins.keyStored", { key: item.name, plugin: readableName(plugin) }));
      },
      onError: () => toast.error(t("abilities.plugins.keyFailed")),
    }),
  );
  if (item.saved)
    return (
      <p data-plugin-key={item.name} className="flex items-center gap-1.5 text-subhead">
        <Check className="size-4 shrink-0 text-success" aria-hidden />
        <span className="min-w-0 truncate">{item.name}</span>
        <span className="text-ink-2">{t("abilities.plugins.keySaved")}</span>
      </p>
    );
  return (
    <form
      data-plugin-key={item.name}
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim() && !save.isPending)
          save.mutate({ botId, name: plugin, key: item.name, value });
      }}
    >
      <SecretField
        id={`plugin-key-${item.name}`}
        label={item.name}
        value={value}
        onChange={setValue}
        maxLength={8192}
      />
      <Button type="submit" disabled={!value.trim()} busy={save.isPending}>
        {t("abilities.plugins.keySave")}
      </Button>
    </form>
  );
}

/** Removal asks once: a plugin from its own address, its settings and its sign-in do not come back. */
function RemovePart({
  botId,
  name,
  plugin,
  title,
  onClose,
}: {
  botId: string;
  name: string;
  plugin: BotPlugin;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const remove = useMutation(
    orpc.abilities.removePlugin.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.abilities.key() });
        toast(t("abilities.plugins.removedDone", { plugin: title }));
        onClose();
      },
      onError: () => toast.error(t("abilities.plugins.removeFailed", { plugin: title })),
    }),
  );
  if (!asking)
    return (
      <Button variant="quiet" data-action="remove-plugin" onClick={() => setAsking(true)}>
        {t("abilities.plugins.remove", { plugin: title })}
      </Button>
    );
  return (
    <div role="group" aria-label={t("abilities.plugins.removeTitle", { plugin: title })}>
      <p className="text-subhead font-medium">
        {t("abilities.plugins.removeTitle", { plugin: title })}
      </p>
      <p className="mt-1 text-footnote text-pretty text-ink-2">
        {t("abilities.plugins.removeBody", { name })}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="danger"
          data-action="confirm-remove-plugin"
          busy={remove.isPending}
          onClick={() => remove.mutate({ botId, name: plugin.name })}
        >
          {t("abilities.plugins.removeConfirm")}
        </Button>
        <Button disabled={remove.isPending} onClick={() => setAsking(false)}>
          {t("abilities.plugins.keep")}
        </Button>
      </div>
    </div>
  );
}
