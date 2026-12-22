import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, Maximize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AppFrame } from "@/components/apps/app-frame";
import { AppVersions, EarlierVersion, useShownVersion } from "@/components/apps/versions";
import { railAppPage } from "@/components/shell/rail-pages";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import type { PanelApp } from "./panel-file";

const iconButton = iconButtonVariants({ size: "sm" });

/**
 * An app open in the chat's panel, beside the Bot that makes it: each publish shows here at once.
 * It moves between its own pages in place, and the full screen opens at the page it is on.
 */
export function AppReader({
  app: { name, page: start },
  backLabel,
  onBack,
}: {
  app: PanelApp;
  backLabel: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const back = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState(start);
  const list = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const app = list.data?.find((each) => each.name === name && each.access.opens);
  const { earlier, show } = useShownVersion(app);
  const full = t("apps.fullScreen", { app: app?.title ?? name });
  useEffect(() => back.current?.focus(), []);
  return (
    <div data-panel-app={name} className="flex h-full flex-col gap-3 px-3 pt-1">
      <div className="flex flex-none items-center gap-1">
        <button
          ref={back}
          type="button"
          data-panel-back
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className={iconButton}
        >
          <ChevronLeft aria-hidden strokeWidth={2} />
        </button>
        <h3 dir="auto" className="min-w-0 flex-1 truncate text-subhead font-semibold">
          {app?.title ?? name}
        </h3>
        {app ? (
          <>
            <AppVersions app={app} earlier={earlier} onShow={show} size="sm" />
            <Link
              {...(page
                ? { to: "/apps/$app/$", params: { app: name, _splat: page } }
                : { to: "/apps/$app", params: { app: name } })}
              data-panel-full
              aria-label={full}
              title={full}
              className={iconButton}
            >
              <Maximize2 aria-hidden strokeWidth={1.85} />
            </Link>
          </>
        ) : null}
      </div>
      {list.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : list.isError ? (
        <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
      ) : app ? (
        <>
          {earlier ? (
            <EarlierVersion app={app} version={earlier} onNewest={() => show(null)} />
          ) : null}
          {app.pages.length > 0 ? (
            <FilterPills
              label={t("apps.pages", { app: app.title })}
              value={railAppPage(app.pages, page) ?? ""}
              options={[
                { value: "", label: app.title },
                ...app.pages.map((each) => ({ value: each.path, label: each.title })),
              ]}
              reset={null}
              onChange={setPage}
              className="flex-none"
            />
          ) : null}
          <AppFrame
            app={app}
            page={page}
            earlier={earlier}
            onPage={setPage}
            className="min-h-80 flex-1"
          />
        </>
      ) : (
        <EmptyState id="panel-app-missing" title={t("apps.missing.title")}>
          {t("apps.missing.body")}
        </EmptyState>
      )}
    </div>
  );
}
