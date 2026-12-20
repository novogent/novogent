import type { ReadyViewEntry } from "@novogent/api/schemas/plans";
import type { ViewSummary } from "@novogent/api/schemas/views";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { LiveFramePage, LiveFramePlaceholder } from "@/components/chat/live-frame";
import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

const PREVIEW_HEIGHT = 240;

/** One row of a list of views: its title over a line about it, opening the view. */
interface ViewRow {
  name: string;
  title: string;
  about: string;
}

/** Views as rows of one card, each opening its view: `?view=`, or `?ready=` for a ready-made one. */
function ViewRows({
  label,
  rows,
  current,
  opens,
}: {
  label: string;
  rows: readonly ViewRow[];
  current: string | null;
  opens: "view" | "ready";
}) {
  const wide = useWide();
  return (
    <nav aria-label={label} className={cn("card", wide ? "p-1.5" : "overflow-hidden")}>
      <ul className={cn("flex flex-col", wide && "gap-0.5")}>
        {rows.map(({ name, title, about }) => (
          <li key={name} className={wide ? undefined : "not-first:separator-t"}>
            <Link
              to="/company/views"
              search={{ [opens]: name }}
              replace={wide}
              {...{ [`data-${opens}-row`]: name }}
              aria-current={current === name ? "true" : undefined}
              data-current={current === name || undefined}
              className={cn(
                "flex items-center gap-2.5 transition-colors focus-visible:-outline-offset-2 active:bg-fill-1",
                wide
                  ? "rounded-2xl px-3.5 py-3 hover:bg-fill-1 data-current:bg-fill-1"
                  : "min-h-14 px-4 py-3",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-subhead font-medium compact:text-body">{title}</span>
                <span className="line-clamp-2 text-caption text-ink-2 compact:text-footnote">
                  {about}
                </span>
              </span>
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

/** The registered views. */
export function ViewList({ views, current }: { views: ViewSummary[]; current: string | null }) {
  const { t } = useTranslation();
  const rows = views.map(({ name, title, use }) => ({ name, title, about: use }));
  return <ViewRows label={t("views.title")} rows={rows} current={current} opens="view" />;
}

/** The ready-made views the company does not have yet. */
export function ReadyViewList({
  views,
  current,
}: {
  views: readonly ReadyViewEntry[];
  current: string | null;
}) {
  const { t } = useTranslation();
  const rows = views.map(({ id, title, promise }) => ({ name: id, title, about: promise }));
  return (
    <section data-ready-views className="space-y-1.5">
      <h2 className="px-1 text-footnote font-medium text-ink-2">{t("views.ready.title")}</h2>
      <ViewRows label={t("views.ready.title")} rows={rows} current={current} opens="ready" />
      <p className="px-1 text-footnote text-pretty text-ink-2">{t("views.ready.note")}</p>
    </section>
  );
}

/** Who registered a view's current version, in words. */
function useMaker(): (by: ViewSummary["by"]) => string {
  const { t } = useTranslation();
  const botName = useBotNames();
  return (by) =>
    by.kind === "bot" && by.id
      ? botName(by.id)
      : by.kind === "person" && by.name
        ? by.name
        : t("views.someone");
}

/** A view's page drawn with its sample data as a reply would draw it. */
function ViewSample({
  name,
  title,
  drawn,
  failed,
}: {
  name: string;
  title: string;
  drawn: { template: string; css: string; sample?: unknown } | undefined;
  failed: boolean;
}) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("views.sample")} className="card flex flex-col gap-3 p-4">
      <h2 className="text-footnote font-medium text-ink-2">{t("views.sample")}</h2>
      {drawn ? (
        <LiveFramePage
          marker={{ "data-view": name }}
          page={drawn.template}
          css={drawn.css}
          title={title}
          caption={title}
          data={drawn.sample}
          start={PREVIEW_HEIGHT}
          onSend={null}
        />
      ) : failed ? (
        <p className="text-footnote text-ink-2">{t("chat.view.unread")}</p>
      ) : (
        <LiveFramePlaceholder
          label={t("chat.view.opening", { name: title })}
          height={PREVIEW_HEIGHT}
        />
      )}
    </section>
  );
}

/** What a Bot writes to draw a view and the data it reads, with a line under them. */
function ViewFacts({
  name,
  schema,
  children,
}: {
  name: string;
  schema: Record<string, unknown> | undefined;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const properties = schema?.properties;
  const fields =
    properties && typeof properties === "object" && !Array.isArray(properties)
      ? Object.keys(properties)
      : [];
  return (
    <div className="card flex flex-col px-4 py-1.5">
      <dl className="flex flex-col [&>div]:flex [&>div]:flex-col [&>div]:gap-1 [&>div]:py-2.5 [&>div:not(:first-child)]:separator-t">
        <div>
          <dt className="text-footnote text-ink-2">{t("views.name")}</dt>
          <dd className="font-mono text-subhead select-text" dir="ltr">
            {name}
          </dd>
        </div>
        {fields.length > 0 ? (
          <div>
            <dt className="text-footnote text-ink-2">{t("views.fields")}</dt>
            <dd className="flex flex-wrap gap-1.5">
              {fields.map((field) => (
                <span
                  key={field}
                  dir="ltr"
                  className="inline-flex h-6.5 items-center rounded-full bg-fill-1 px-2.5 font-mono text-caption"
                >
                  {field}
                </span>
              ))}
            </dd>
          </div>
        ) : null}
      </dl>
      {children}
    </div>
  );
}

/**
 * One view open: its page drawn with its sample data as a reply would draw it, then what a Bot
 * writes to draw it, the data it reads, and who registered it when.
 */
export function ViewDetail({ view }: { view: ViewSummary }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const maker = useMaker();
  const version = useQuery({
    ...orpc.views.drawn.queryOptions({ input: { id: view.version } }),
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ViewSample
        name={view.name}
        title={view.title}
        drawn={version.data}
        failed={version.isError}
      />
      <ViewFacts name={view.name} schema={view.schema}>
        <p className="py-2.5 text-footnote text-ink-2 separator-t">
          {t("views.by", { name: maker(view.by) })} ·{" "}
          {t("views.changed", { when: words.time(view.at, Date.now()) })}
        </p>
      </ViewFacts>
    </div>
  );
}

/** A ready-made view open, drawn with its sample before anyone adds it. */
export function ReadyViewDetail({ view }: { view: ReadyViewEntry }) {
  const language = useLanguage();
  const drawn = useQuery({
    ...orpc.templates.drawnView.queryOptions({ input: { id: view.id, language } }),
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ViewSample name={view.id} title={view.title} drawn={drawn.data} failed={drawn.isError} />
      <ViewFacts name={view.id} schema={drawn.data?.schema} />
    </div>
  );
}
