import type { ViewSummary } from "@novogent/api/schemas/views";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

import { LiveFramePage } from "@/components/chat/live-frame";
import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

const PREVIEW_HEIGHT = 240;

/** The registered views as rows of one card, each opening its view (`?view=`). */
export function ViewList({ views, current }: { views: ViewSummary[]; current: string | null }) {
  const { t } = useTranslation();
  const wide = useWide();
  return (
    <nav aria-label={t("views.title")} className={cn("card", wide ? "p-1.5" : "overflow-hidden")}>
      <ul className={cn("flex flex-col", wide && "gap-0.5")}>
        {views.map((view) => (
          <li key={view.name} className={wide ? undefined : "not-first:separator-t"}>
            <Link
              to="/company/views"
              search={{ view: view.name }}
              replace={wide}
              data-view-row={view.name}
              aria-current={current === view.name ? "true" : undefined}
              data-current={current === view.name || undefined}
              className={cn(
                "flex items-center gap-2.5 transition-colors focus-visible:-outline-offset-2 active:bg-fill-1",
                wide
                  ? "rounded-2xl px-3.5 py-3 hover:bg-fill-1 data-current:bg-fill-1"
                  : "min-h-14 px-4 py-3",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-subhead font-medium compact:text-body">
                  {view.title}
                </span>
                <span className="line-clamp-2 text-caption text-ink-2 compact:text-footnote">
                  {view.use}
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

/**
 * One view open: its page drawn with its sample data as a reply would draw it, then what a Bot
 * writes to draw it, the data it reads, and who registered it when.
 */
export function ViewDetail({ view }: { view: ViewSummary }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const maker = useMaker();
  const version = useQuery({
    ...orpc.views.version.queryOptions({ input: { id: view.version } }),
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });
  const properties = view.schema.properties;
  const fields =
    properties && typeof properties === "object" && !Array.isArray(properties)
      ? Object.keys(properties)
      : [];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section aria-label={t("views.sample")} className="card flex flex-col gap-3 p-4">
        <h2 className="text-footnote font-medium text-ink-2">{t("views.sample")}</h2>
        {version.data ? (
          <LiveFramePage
            marker={{ "data-view": view.name }}
            page={version.data.template}
            title={view.title}
            caption={view.title}
            data={version.data.sample}
            start={PREVIEW_HEIGHT}
            onSend={null}
          />
        ) : version.isError ? (
          <p className="text-footnote text-ink-2">{t("chat.view.unread")}</p>
        ) : (
          <div
            role="status"
            aria-label={t("chat.view.opening", { name: view.title })}
            style={{ height: PREVIEW_HEIGHT }}
            className="animate-pulse rounded-xl bg-fill-1"
          />
        )}
      </section>
      <div className="card flex flex-col px-4 py-1.5">
        <dl className="flex flex-col [&>div]:flex [&>div]:flex-col [&>div]:gap-1 [&>div]:py-2.5 [&>div:not(:first-child)]:separator-t">
          <div>
            <dt className="text-footnote text-ink-2">{t("views.name")}</dt>
            <dd className="font-mono text-subhead select-text" dir="ltr">
              {view.name}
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
        <p className="py-2.5 text-footnote text-ink-2 separator-t">
          {t("views.by", { name: maker(view.by) })} ·{" "}
          {t("views.changed", { when: words.time(view.at, Date.now()) })}
        </p>
      </div>
    </div>
  );
}
