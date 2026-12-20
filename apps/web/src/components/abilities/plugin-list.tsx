import type { BotPlugin } from "@novogent/api/schemas/abilities";
import { countOn, readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery } from "@tanstack/react-query";
import { Plus, TriangleAlert } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { useSwitching } from "./use-switching";

const PluginStoreSheet = lazy(() =>
  import("./plugin-store-sheet").then((module) => ({ default: module.PluginStoreSheet })),
);

/** The plugins installed into the Bot, each on or off, and the way to Hermes's plugin catalog. */
export function PluginList({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [storeOpen, setStoreOpen] = useState(false);
  // Mounted on the first open and kept, so closing still plays the sheet's exit.
  const [storeLoaded, setStoreLoaded] = useState(false);
  const input = { botId };
  const plugins = useQuery({
    ...orpc.abilities.plugins.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const switching = useSwitching<BotPlugin>({
    queryKey: orpc.abilities.plugins.queryKey({ input }),
    send: ({ name: plugin, on }) => client.abilities.setPlugin({ botId, name: plugin, on }),
    failed: (plugin) => t("abilities.plugins.changeFailed", { plugin: readableName(plugin.name) }),
    retry: t("common.retry"),
  });

  return (
    <section aria-labelledby="plugins-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="plugins-title" className="text-title">
          {t("abilities.plugins.title")}
        </h2>
        {plugins.data && plugins.data.length > 0 ? (
          <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
            {t("abilities.on", { count: countOn(plugins.data) })}
          </span>
        ) : null}
      </div>

      {plugins.isPending ? (
        <ListSkeleton rows={2} />
      ) : plugins.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(plugins.error)}
          message={t("abilities.plugins.loadFailed")}
          onRetry={() => void plugins.refetch()}
        />
      ) : plugins.data.length === 0 ? (
        <p className="card px-4 py-5 text-subhead text-pretty text-ink-2">
          {t("abilities.plugins.empty", { name })}
        </p>
      ) : (
        <>
          {!owner && access.isSuccess ? (
            <p className="px-4 text-footnote text-pretty text-ink-2">
              {t("abilities.plugins.ownerOnly")}
            </p>
          ) : null}
          <ListGroup>
            {plugins.data.map((plugin) => (
              <PluginRow
                key={plugin.name}
                plugin={plugin}
                locked={!owner}
                busy={switching.pending.has(plugin.name)}
                onToggle={(on) => void switching.change(plugin, { ...plugin, on })}
              />
            ))}
          </ListGroup>
        </>
      )}

      {plugins.isError ? null : (
        <ListGroup>
          <ButtonRow
            icon={
              <Tile>
                <Plus />
              </Tile>
            }
            title={t("abilities.plugins.open")}
            onClick={() => {
              setStoreLoaded(true);
              setStoreOpen(true);
            }}
          />
        </ListGroup>
      )}
      {storeLoaded ? (
        <Suspense fallback={null}>
          <PluginStoreSheet
            botId={botId}
            name={name}
            open={storeOpen}
            onOpenChange={setStoreOpen}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

function PluginRow({
  plugin,
  locked,
  busy,
  onToggle,
}: {
  plugin: BotPlugin;
  locked: boolean;
  busy: boolean;
  onToggle: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  const title = readableName(plugin.name);
  const noteId = `plugin-${plugin.name}-note`;
  const note = plugin.removed
    ? t("abilities.plugins.removed")
    : plugin.fromCatalog
      ? null
      : t("abilities.plugins.fromGit");
  return (
    <li
      data-plugin={plugin.name}
      className="flex min-h-15 items-center gap-2 py-2.5 ps-4 pe-2 not-first:separator-t"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium">{title}</p>
        {plugin.description ? (
          <p className="line-clamp-2 text-footnote text-ink-2">{plugin.description}</p>
        ) : null}
        {note ? (
          <p id={noteId} className="mt-0.5 flex gap-1.5 text-footnote text-pretty text-ink-2">
            {plugin.removed ? (
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            ) : null}
            {note}
          </p>
        ) : null}
      </div>
      <Switch
        checked={plugin.on}
        label={title}
        disabled={locked}
        busy={busy}
        describedBy={note ? noteId : undefined}
        onCheckedChange={onToggle}
      />
    </li>
  );
}
