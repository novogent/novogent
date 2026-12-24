import { isErrorLine, useServerLog } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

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
  const selection = useServerHome(home);
  const { choice, bots } = selection;
  const botOptions = useBotOptions(bots);
  const page = useServerLog(selection);
  const { log, available, ofHermes } = page;

  return (
    <SettingsPage
      title={t("settings.logs.title")}
      intro={t("settings.logs.intro")}
      backSearch={homeSearch(home)}
      actions={
        access.data?.superadmin && available ? (
          <IconButton
            variant="raised"
            label={t("settings.logs.refresh")}
            disabled={log.isFetching}
            aria-busy={log.isFetching || undefined}
            onClick={page.refresh}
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
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label={t("settings.logs.source")}>
                      {({ id }) => (
                        <Select
                          id={id}
                          name="source"
                          value={page.source}
                          options={page.sources}
                          onValueChange={page.setSource}
                        />
                      )}
                    </Field>
                    {ofHermes ? (
                      <Field label={t("settings.logs.bot")}>
                        {({ id }) => (
                          <Select
                            id={id}
                            name="bot"
                            value={page.botId}
                            options={botOptions}
                            onValueChange={page.setBot}
                          />
                        )}
                      </Field>
                    ) : null}
                  </div>
                  {ofHermes ? (
                    <Segmented
                      legend={t("settings.logs.level")}
                      value={page.level}
                      onChange={page.setLevel}
                      options={page.levels.map((each) => ({ ...each, name: each.label }))}
                    />
                  ) : null}
                  <Field label={t("settings.logs.search")} hint={t("settings.logs.searchHint")}>
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        type="search"
                        name="search"
                        value={page.typed}
                        maxLength={200}
                        aria-describedby={describedBy}
                        onChange={(event) => page.setTyped(event.target.value)}
                      />
                    )}
                  </Field>
                </div>
                {page.failed ? (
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
            className={isErrorLine(line) ? "block text-danger" : "block text-ink"}
          >
            {line}
          </span>
        ))}
      </pre>
    </div>
  );
}
