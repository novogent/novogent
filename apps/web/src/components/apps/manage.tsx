import type { AppProblem, AppSummary } from "@novogent/api/schemas/apps";
import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Lock, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { Notice } from "@/components/states";
import { useFrameLocale } from "@/lib/page-frame";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

import { AppIcon } from "./app-icon";
import { AppAsking } from "./asking";
import { AppSharing } from "./sharing";

/** The published apps as rows of one card, each opening its page here with `?app=`. */
export function AppList({ apps, current }: { apps: AppSummary[]; current: string | null }) {
  const { t } = useTranslation();
  const wide = useWide();
  return (
    <nav aria-label={t("apps.title")} className={cn("card", wide ? "p-1.5" : "overflow-hidden")}>
      <ul className={cn("flex flex-col", wide && "gap-0.5")}>
        {apps.map((app) => (
          <li key={app.name} className={wide ? undefined : "not-first:separator-t"}>
            <Link
              to="/company/apps"
              search={{ app: app.name }}
              replace={wide}
              data-app-row={app.name}
              aria-current={current === app.name ? "true" : undefined}
              data-current={current === app.name || undefined}
              className={cn(
                "flex items-center gap-3 transition-colors focus-visible:-outline-offset-2 active:bg-fill-1",
                wide
                  ? "rounded-2xl px-3 py-2.5 hover:bg-fill-1 data-current:bg-fill-1"
                  : "min-h-14 px-4 py-3",
              )}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-fill-1 text-ink">
                <AppIcon mask={app.iconMask} className="size-4.5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-subhead font-medium compact:text-body">
                  {app.title}
                </span>
                <span className="line-clamp-2 text-caption text-ink-2 compact:text-footnote">
                  {app.description || app.name}
                </span>
              </span>
              {app.problems.length > 0 ? (
                <TriangleAlert
                  aria-label={t("apps.problems.title")}
                  className="size-4 shrink-0 text-warning"
                />
              ) : null}
              {app.access.opens ? null : (
                <Lock
                  aria-label={t("apps.sharing.closedToYou")}
                  className="size-4 shrink-0 text-ink-3"
                />
              )}
              {wide ? null : (
                <ChevronRight
                  aria-hidden
                  className="size-4.5 shrink-0 text-ink-3 rtl:-scale-x-100"
                />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Who published a version, in words. */
function useMaker(): (by: AppSummary["by"]) => string {
  const { t } = useTranslation();
  const botName = useBotNames();
  return (by) =>
    by.kind === "bot" && by.id
      ? botName(by.id)
      : by.kind === "person" && by.name
        ? by.name
        : t("apps.someone");
}

/** One fact of the facts card: its name over its value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-footnote text-ink-2">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** Names in code, each as a small grey pill. */
function Pills({ items, empty }: { items: readonly string[]; empty: string }) {
  if (items.length === 0) return <span className="text-subhead text-ink-2">{empty}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          dir="ltr"
          className="inline-flex h-6.5 max-w-full items-center truncate rounded-full bg-fill-1 px-2.5 font-mono text-caption"
        >
          {item}
        </span>
      ))}
    </span>
  );
}

/**
 * What went wrong in the app: what its publish found in the build, then what its page threw or
 * failed to call while people used this version, the latest first. The Bot that keeps the app reads
 * the same list with `apps.problems`.
 */
function Problems({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const used = useQuery({
    ...orpc.apps.problems.queryOptions({ input: { name: app.name } }),
    meta: { ownErrorState: true },
  });
  const seen: AppProblem[] = used.data ?? [];
  if (app.problems.length === 0 && seen.length === 0)
    return (
      <p data-app-problems="none" className="px-1 text-footnote text-ink-2">
        {used.isPending ? t("common.loading") : t("apps.problems.none")}
      </p>
    );
  return (
    <section data-app-problems className="flex flex-col gap-2">
      <h3 className="px-1 text-footnote font-medium text-ink-2">{t("apps.problems.title")}</h3>
      {app.problems.map((problem) => (
        <Notice key={`${problem.file}:${problem.message}`} tone="warning" icon={<TriangleAlert />}>
          {problem.file ? (
            <span dir="ltr" className="me-1.5 font-mono text-caption">
              {problem.file}
            </span>
          ) : null}
          <span dir="ltr">{problem.message}</span>
        </Notice>
      ))}
      {seen.map((problem) => (
        <Notice key={`${problem.kind}:${problem.message}`} tone="warning" icon={<TriangleAlert />}>
          <span dir="ltr" className="line-clamp-4 font-mono text-caption break-all">
            {problem.message}
          </span>
          <span className="mt-1 block text-caption text-ink-2">
            {t(problem.kind === "call" ? "apps.problems.call" : "apps.problems.error", {
              count: problem.count,
              when: words.time(problem.lastAt, Date.now()),
            })}
          </span>
        </Notice>
      ))}
    </section>
  );
}

/**
 * One app open on the Apps page: what it is and where it comes from, what it may reach and keep,
 * and what went wrong in it.
 */
export function AppDetail({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const maker = useMaker();
  const botName = useBotNames();
  const locale = useFrameLocale();
  const history = useQuery({
    ...orpc.apps.history.queryOptions({ input: { name: app.name } }),
    enabled: app.access.opens,
    meta: { ownErrorState: true },
  });
  const versions = history.data?.filter((version) => !version.removed).length;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <AppSharing app={app} />
      {app.ask ? <AppAsking app={app} /> : null}
      <div className="card flex flex-col px-4 py-1.5">
        <dl className="flex flex-col [&>div]:flex [&>div]:flex-col [&>div]:gap-1 [&>div]:py-2.5 [&>div:not(:first-child)]:separator-t">
          <Fact label={t("apps.facts.bot")}>
            <span className="text-subhead">{botName(app.bot)}</span>
          </Fact>
          <Fact label={t("apps.facts.folder")}>
            <span dir="ltr" className="font-mono text-subhead break-all select-text">
              {app.folder}
            </span>
          </Fact>
          <Fact label={t("apps.facts.collections")}>
            <Pills
              items={app.collections.map(({ name, access }) =>
                access === "shared" ? name : `${name} · ${t(`apps.facts.access.${access}`)}`,
              )}
              empty={t("apps.facts.none")}
            />
          </Fact>
          <Fact label={t("apps.facts.actions")}>
            <Pills items={app.actions} empty={t("apps.facts.none")} />
          </Fact>
          <Fact label={t("apps.facts.network")}>
            <Pills items={app.network} empty={t("apps.facts.noNetwork")} />
          </Fact>
          <Fact label={t("apps.facts.build")}>
            <span className="text-subhead">
              {t("apps.facts.files", { count: app.files, size: fileSize(app.bytes, locale) })}
            </span>
          </Fact>
          <Fact label={t("apps.facts.backend")}>
            {app.backend ? (
              <>
                <span className="text-subhead">
                  {t("apps.facts.files", {
                    count: app.backend.files,
                    size: fileSize(app.backend.bytes, locale),
                  })}
                </span>
                <span className="mt-1 block text-caption text-ink-2">
                  {t("apps.facts.backendNote")}
                </span>
              </>
            ) : (
              <span className="text-subhead">{t("apps.facts.noBackend")}</span>
            )}
          </Fact>
        </dl>
        <p className="py-2.5 text-footnote text-ink-2 separator-t">
          {t("apps.by", { name: maker(app.by) })} ·{" "}
          {t("apps.changed", { when: words.time(app.at, Date.now()) })}
          {versions && versions > 1 ? ` · ${t("apps.versions", { count: versions })}` : null}
        </p>
      </div>
      {app.access.opens ? <Problems app={app} /> : null}
    </div>
  );
}
