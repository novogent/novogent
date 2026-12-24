import type { BotPlugin } from "@novogent/api/schemas/abilities";
import { countOn, readableName } from "@novogent/core";
import { useBotPlugins } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { Ellipsis, Plus, TriangleAlert } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";

const PluginSheet = lazy(() =>
  import("./plugin-sheet").then((module) => ({ default: module.PluginSheet })),
);

const PluginStoreSheet = lazy(() =>
  import("./plugin-store-sheet").then((module) => ({ default: module.PluginStoreSheet })),
);

/** The plugins installed into the Bot, each on or off, and the way to Hermes's plugin catalog. */
export function PluginList({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [storeOpen, setStoreOpen] = useState(false);
  // Mounted on the first open and kept, so closing still plays the sheet's exit.
  const [storeLoaded, setStoreLoaded] = useState(false);
  const page = useBotPlugins(botId);
  const { plugins, owner, updateOf } = page;
  const [opened, setOpened] = useState<string | null>(null);
  const shown = plugins.data?.find((plugin) => plugin.name === opened);

  return (
    <section aria-labelledby="plugins-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="plugins-title" className="font-heading text-title">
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
          {page.ownerOnly ? (
            <p className="px-1 text-footnote text-pretty text-ink-2">
              {t("abilities.plugins.ownerOnly")}
            </p>
          ) : null}
          <ListGroup>
            {plugins.data.map((plugin) => (
              <PluginRow
                key={plugin.name}
                plugin={plugin}
                locked={!owner}
                busy={page.pending.has(plugin.name)}
                hasUpdate={updateOf(plugin.name) !== undefined}
                needsYou={page.needsYou(plugin.name)}
                onToggle={(on) => page.turn(plugin, on)}
                onOpen={() => setOpened(plugin.name)}
              />
            ))}
          </ListGroup>
          {page.auto !== null ? (
            <ListGroup footer={t("abilities.plugins.autoNote")}>
              <Row
                wrap
                title={t("abilities.plugins.auto")}
                trailing={
                  <Switch
                    id="plugins-auto"
                    checked={page.auto}
                    label={t("abilities.plugins.auto")}
                    disabled={!owner}
                    busy={page.autoBusy}
                    onCheckedChange={page.setAuto}
                  />
                }
              />
              {page.updatable ? (
                <ButtonRow
                  id="plugins-update-all"
                  title={
                    <span className="text-accent">
                      {t(
                        page.updating
                          ? "abilities.plugins.updating"
                          : "abilities.plugins.updateAll",
                      )}
                    </span>
                  }
                  disabled={page.updating}
                  onClick={page.updateAll}
                />
              ) : null}
            </ListGroup>
          ) : null}
          {page.updateFailed ? (
            <p role="alert" className="px-1 text-footnote text-danger">
              {t("abilities.plugins.updateAllFailed")}
            </p>
          ) : page.updated ? (
            <ul role="status" className="space-y-1 px-1 text-footnote text-pretty text-ink-2">
              {page.updated.length === 0 ? (
                <li>{t("abilities.plugins.allCurrent")}</li>
              ) : (
                page.updated.map((line) => <li key={line.name}>{line.text}</li>)
              )}
            </ul>
          ) : null}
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
      {shown ? (
        <Suspense fallback={null}>
          <PluginSheet
            key={shown.name}
            botId={botId}
            name={name}
            plugin={shown}
            update={updateOf(shown.name)}
            onClose={() => setOpened(null)}
          />
        </Suspense>
      ) : null}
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
  hasUpdate,
  needsYou,
  onToggle,
  onOpen,
}: {
  plugin: BotPlugin;
  locked: boolean;
  busy: boolean;
  hasUpdate: boolean;
  /** Updating every plugin left this one for a person to decide. */
  needsYou: boolean;
  onToggle: (on: boolean) => void;
  onOpen: () => void;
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
        {hasUpdate ? (
          <p className="mt-0.5 text-footnote font-medium">
            {t(needsYou ? "abilities.plugins.needsYou" : "abilities.plugins.hasUpdate")}
          </p>
        ) : null}
      </div>
      {locked ? null : (
        <IconButton
          data-action="plugin-options"
          label={t("abilities.plugins.manage", { plugin: title })}
          onClick={onOpen}
        >
          <Ellipsis aria-hidden />
        </IconButton>
      )}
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
