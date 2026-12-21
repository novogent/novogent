import type { LogLevelChoice, LogSource } from "@novogent/api/schemas/health";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { skipToken, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useBotOptions } from "@/components/bot-options";
import { HomeChoice } from "@/components/roster/home-choice";
import { homeSearch, modelSearch } from "@/components/settings/model-home";
import { OwnerOnly } from "@/components/settings/owner-only";
import { useServerHome } from "@/components/settings/server-health";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/logs")({
  validateSearch: modelSearch,
  component: LogsScreen,
});

const SOURCES: readonly LogSource[] = ["errors", "agent", "gateway", "mcp", "update", "server"];
const LEVELS: readonly LogLevelChoice[] = ["all", "info", "warning", "error"];
/** How long typing rests before the search is read. */
const SEARCH_REST_MS = 300;

/**
 * The owner reads the newest lines of Hermes's logs, each Bot's, and of Novogent's own server where
 * its installation keeps one: the log, the Bot, the lowest level and words to look for narrow them.
 */
function LogsScreen() {
  const { home = "primary" } = Route.useSearch();
  return <MachineLogs key={home} home={home} />;
}

function MachineLogs({ home }: { home: string }) {
  const { t } = useTranslation();
  const navigate = Route.useNavigate();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const { choice, primary, bots, defaultBot } = useServerHome(home);
  const available = primary || choice.available;
  const botOptions = useBotOptions(bots);
  const sources = SOURCES.filter((source) => primary || source !== "server");
  const [source, setSource] = useState<LogSource>("errors");
  const [chosenBot, setChosenBot] = useState<string | null>(null);
  const [level, setLevel] = useState<LogLevelChoice>("all");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const rest = setTimeout(() => setSearch(typed.trim()), SEARCH_REST_MS);
    return () => clearTimeout(rest);
  }, [typed]);
  const wanted = chosenBot ?? defaultBot?.id;
  const botId = choice.available ? (bots.find((bot) => bot.id === wanted)?.id ?? null) : null;
  const ofHermes = source !== "server";
  const log = useQuery({
    ...orpc.settings.serverLog.queryOptions({
      input:
        !owner || !available || (source === "server" && !primary)
          ? skipToken
          : source === "server"
            ? { source, search }
            : botId
              ? { source, botId, level, search }
              : skipToken,
    }),
    meta: { ownErrorState: true },
  });

  return (
    <SettingsPage
      title={t("settings.logs.title")}
      intro={t("settings.logs.intro")}
      backSearch={homeSearch(home)}
      actions={
        owner && available ? (
          <IconButton
            variant="raised"
            label={t("settings.logs.refresh")}
            disabled={log.isFetching}
            aria-busy={log.isFetching || undefined}
            onClick={() => (ofHermes && !botId ? choice.retry() : void log.refetch())}
          >
            <RefreshCw />
          </IconButton>
        ) : null
      }
    >
      <OwnerOnly access={access} status={access}>
        {() => (
          <>
            <HomeChoice
              id="logs-home"
              choice={choice}
              className="max-w-80"
              onChange={(next) => void navigate({ search: homeSearch(next), replace: true })}
            />
            {available ? (
              <div className="space-y-6">
                <div className="card space-y-4 p-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("settings.logs.source")}>
                      {({ id }) => (
                        <Select
                          id={id}
                          name="source"
                          value={source}
                          options={sources.map((each) => ({
                            value: each,
                            label: t(`settings.logs.sources.${each}`),
                          }))}
                          onValueChange={setSource}
                        />
                      )}
                    </Field>
                    {ofHermes ? (
                      <Field label={t("settings.logs.bot")}>
                        {({ id }) => (
                          <Select
                            id={id}
                            name="bot"
                            value={botId}
                            options={botOptions}
                            onValueChange={setChosenBot}
                          />
                        )}
                      </Field>
                    ) : null}
                  </div>
                  {ofHermes ? (
                    <Segmented
                      legend={t("settings.logs.level")}
                      value={level}
                      onChange={setLevel}
                      options={LEVELS.map((each) => ({
                        value: each,
                        label: t(`settings.logs.levels.${each}`),
                        name: t(`settings.logs.levels.${each}`),
                      }))}
                    />
                  ) : null}
                  <Field label={t("settings.logs.search")} hint={t("settings.logs.searchHint")}>
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        type="search"
                        name="search"
                        value={typed}
                        maxLength={200}
                        aria-describedby={describedBy}
                        onChange={(event) => setTyped(event.target.value)}
                      />
                    )}
                  </Field>
                </div>
                {log.isError ||
                log.isPaused ||
                (ofHermes && !botId && choice.status !== "loading") ? (
                  <EmptyState role="alert">{t("settings.logs.failed")}</EmptyState>
                ) : log.data?.lines === null ? (
                  <EmptyState>{t("settings.logs.noServerLog")}</EmptyState>
                ) : log.data && log.data.lines.length === 0 ? (
                  <EmptyState quiet>{t("settings.logs.empty")}</EmptyState>
                ) : (
                  <LogLines lines={log.data?.lines ?? []} busy={log.isPending} />
                )}
              </div>
            ) : null}
          </>
        )}
      </OwnerOnly>
    </SettingsPage>
  );
}

/** The lines in their own scrolling box, opened at the newest; an error line is marked. */
function LogLines({ lines, busy }: { lines: string[]; busy: boolean }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [lines]);
  return (
    <div
      ref={box}
      role="region"
      aria-label={t("settings.logs.lines")}
      aria-busy={busy || undefined}
      tabIndex={0}
      className="card max-h-[70vh] overflow-auto p-3"
    >
      <pre className="font-mono text-caption whitespace-pre-wrap break-all">
        {lines.map((line, index) => (
          <span
            // Lines repeat word for word, so their place is part of their key.
            key={`${index}:${line}`}
            className={/ (ERROR|CRITICAL) /.test(line) ? "block text-danger" : "block text-ink"}
          >
            {line}
          </span>
        ))}
      </pre>
    </div>
  );
}
