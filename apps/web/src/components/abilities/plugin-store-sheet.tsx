import type { CatalogPlugin } from "@novogent/api/schemas/abilities";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, Search, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { orpc } from "@/utils/orpc";

import { useRefreshWhenDone, whileRunning } from "./install-progress";
import { PluginKeys } from "./plugin-sheet";

const TIERS = new Set(["official", "verified", "community"]);

/** Finds plugins in Hermes's curated catalog and installs one into this Bot. */
export function PluginStoreSheet({
  botId,
  name,
  open,
  onOpenChange,
}: {
  botId: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t("abilities.plugins.store.title")}
      description={t("abilities.plugins.store.subtitle", { name })}
    >
      <StoreBody botId={botId} name={name} />
    </Sheet>
  );
}

function tierOf(plugin: CatalogPlugin, t: (key: string) => string): string {
  return t(`abilities.plugins.store.tier.${TIERS.has(plugin.tier) ? plugin.tier : "community"}`);
}

function StoreBody({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<CatalogPlugin | null>(null);
  const results = useQuery({
    ...orpc.abilities.pluginSearch.queryOptions({ input: { botId, query: term } }),
    enabled: term !== "",
    staleTime: 5 * 60_000,
    meta: { ownErrorState: true },
  });

  if (picked) {
    return (
      <PluginDetail botId={botId} name={name} plugin={picked} onBack={() => setPicked(null)} />
    );
  }

  return (
    <div className="pb-1">
      <form
        role="search"
        className="relative mb-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(draft.trim());
        }}
      >
        <Search
          className="pointer-events-none absolute start-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <label className="sr-only" htmlFor="plugin-search">
          {t("abilities.plugins.store.search")}
        </label>
        <Input
          id="plugin-search"
          type="search"
          value={draft}
          maxLength={100}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("abilities.plugins.store.search")}
          autoComplete="off"
          enterKeyHint="search"
          className="ps-11"
        />
      </form>

      {term === "" ? (
        <p className="px-1 text-subhead text-pretty text-ink-2">
          {t("abilities.plugins.store.hint")}
        </p>
      ) : results.isPending ? (
        <p role="status" className="px-1 text-subhead text-ink-2">
          {t("abilities.plugins.store.searching")}
        </p>
      ) : results.isError ? (
        <p role="alert" className="px-1 text-subhead text-danger">
          {t("abilities.plugins.store.searchFailed")}
        </p>
      ) : results.data.length === 0 ? (
        <p role="status" className="px-1 text-subhead text-ink-2">
          {t("abilities.plugins.store.noMatch", { query: term })}
        </p>
      ) : (
        <ul className="card overflow-hidden">
          {results.data.map((plugin) => (
            <li key={plugin.name} className="not-first:separator-t">
              <button
                type="button"
                data-plugin={plugin.name}
                onClick={() => setPicked(plugin)}
                className="pressable flex min-h-15 w-full items-center gap-2 px-4 py-2.5 text-start"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{plugin.title}</span>
                  {plugin.description ? (
                    <span className="line-clamp-2 text-footnote text-ink-2">
                      {plugin.description}
                    </span>
                  ) : null}
                  <span className="block text-caption text-ink-3">
                    {plugin.installed ? t("abilities.plugins.store.installed") : tierOf(plugin, t)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PluginDetail({
  botId,
  name,
  plugin,
  onBack,
}: {
  botId: string;
  name: string;
  plugin: CatalogPlugin;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const install = useMutation(orpc.abilities.pluginInstall.mutationOptions());
  const job = install.data?.job;
  const progress = useQuery({
    ...orpc.abilities.pluginInstallState.queryOptions({
      input: { botId, job: job ?? "-" },
    }),
    enabled: job !== undefined,
    refetchInterval: whileRunning,
    meta: { ownErrorState: true },
  });
  const state = progress.data?.state;
  useRefreshWhenDone(state, [
    orpc.abilities.plugins.queryKey({ input: { botId } }),
    orpc.abilities.tools.queryKey({ input: { botId } }),
  ]);

  const installed = plugin.installed || state === "done";
  const installing = install.isPending || (job !== undefined && (!state || state === "running"));
  const failed = install.isError || state === "failed" || progress.isError;
  const list = (items: string[]) =>
    new Intl.ListFormat(i18n.language, { type: "unit" }).format(items);
  const meta = [
    tierOf(plugin, t),
    plugin.maintainer ? t("abilities.plugins.store.by", { maintainer: plugin.maintainer }) : null,
    plugin.version ? t("abilities.plugins.store.version", { version: plugin.version }) : null,
  ].filter(Boolean);
  const link = plugin.docsUrl ?? plugin.repo;

  return (
    <div className="pb-1">
      <Button
        variant="accent"
        icon={<ChevronLeft aria-hidden />}
        onClick={onBack}
        className="-ms-3 mb-3"
      >
        {t("abilities.plugins.store.back")}
      </Button>
      <h3 className="text-body font-semibold">{plugin.title}</h3>
      <p className="mt-1 text-footnote text-ink-3">{meta.join(" · ")}</p>
      {plugin.description ? (
        <p className="mt-3 text-subhead text-pretty whitespace-pre-line text-ink-2 select-text">
          {plugin.description}
        </p>
      ) : null}
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "accent" }), "-ms-4 mt-2")}
        >
          {t("abilities.plugins.store.docs")}
          <ExternalLink aria-hidden />
        </a>
      ) : null}

      {plugin.tools.length > 0 || plugin.hooks > 0 || plugin.needsKeys.length > 0 ? (
        <div className="mt-5 rounded-xl bg-fill-1 px-4 py-3">
          <p className="text-subhead font-medium">{t("abilities.plugins.store.adds")}</p>
          <ul className="mt-1.5 flex flex-col gap-1 text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
            {plugin.tools.length > 0 ? (
              <li>
                {t("abilities.plugins.store.tools", {
                  count: plugin.tools.length,
                  tools: list(plugin.tools),
                })}
              </li>
            ) : null}
            {plugin.hooks > 0 ? (
              <li>{t("abilities.plugins.store.hooks", { count: plugin.hooks, name })}</li>
            ) : null}
            {plugin.needsKeys.length > 0 ? (
              <li>{t("abilities.plugins.store.keys", { keys: list(plugin.needsKeys) })}</li>
            ) : null}
          </ul>
        </div>
      ) : null}
      {plugin.knownIssues > 0 ? (
        <p className="mt-3 flex gap-1.5 px-4 text-footnote text-pretty text-ink-2">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
          {t("abilities.plugins.store.knownIssues", { count: plugin.knownIssues })}
        </p>
      ) : null}

      <div className="mt-6">
        {installed ? (
          <div className="space-y-6">
            <p role="status" className="text-center text-subhead text-ink-2">
              {t("abilities.plugins.store.installedFor", { name })}
            </p>
            {owner && plugin.needsKeys.length > 0 ? (
              <PluginKeys botId={botId} plugin={plugin.name} />
            ) : null}
          </div>
        ) : plugin.tooNew ? (
          <p className="text-center text-subhead text-pretty text-ink-2">
            {t("abilities.plugins.store.tooNew")}
          </p>
        ) : (
          <>
            {failed ? (
              <p role="alert" className="mb-2.5 text-center text-footnote text-pretty text-danger">
                {t("abilities.plugins.store.installFailed")}
              </p>
            ) : !owner && access.isSuccess ? (
              <p className="mb-2.5 text-center text-footnote text-pretty text-ink-2">
                {t("abilities.plugins.store.ownerOnly")}
              </p>
            ) : (
              <p className="mb-2.5 text-center text-footnote text-pretty text-ink-2">
                {t("abilities.plugins.store.consent", { name })}
              </p>
            )}
            <Button
              variant="primary"
              size="lg"
              disabled={!owner || installing}
              onClick={() => install.mutate({ botId, name: plugin.name })}
            >
              {installing
                ? t("abilities.plugins.store.installing")
                : t("abilities.plugins.store.install")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
