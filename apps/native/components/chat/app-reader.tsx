import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { useQuery } from "@tanstack/react-query";
import { Maximize2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AppFrame } from "@/components/apps/app-frame";
import { AppPages } from "@/components/apps/app-pages";
import { AppVersions, EarlierVersion, useShownVersion } from "@/components/apps/versions";

import type { PanelApp } from "./panel-file";
import { ReaderHead } from "./panel-reader";

/**
 * An app open in the chat's panel: each publish shows here at once. It moves between its own pages
 * in place, and the full screen opens at the page it is on.
 */
export function AppReader({
  app: { name, page: start },
  backLabel,
  onBack,
  onLeave,
}: {
  app: PanelApp;
  backLabel: string;
  onBack: () => void;
  /** Closes the panel and goes to a page. */
  onLeave: (path: `/${string}`) => void;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const [page, setPage] = useState(start);
  const list = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const app = list.data?.find((each) => each.name === name && each.access.opens);
  const { earlier, show } = useShownVersion(app);
  return (
    <View testID="panel-app" className="flex-1 gap-3">
      <ReaderHead title={app?.title ?? name} backLabel={backLabel} onBack={onBack}>
        {app ? (
          <>
            <AppVersions app={app} earlier={earlier} onShow={show} />
            <IconButton
              testID="panel-full"
              icon={Maximize2}
              label={t("apps.fullScreen", { app: app.title })}
              onPress={() => onLeave(page ? `/apps/${name}/${page}` : `/apps/${name}`)}
            />
          </>
        ) : null}
      </ReaderHead>
      {list.isPending ? (
        <ListSkeleton rows={3} />
      ) : list.isError ? (
        <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
      ) : app ? (
        <>
          {earlier ? (
            <EarlierVersion app={app} version={earlier} onNewest={() => show(null)} />
          ) : null}
          <AppPages app={app} page={page} onPage={setPage} />
          <AppFrame app={app} page={page} earlier={earlier} onPage={setPage} onLeave={onLeave} />
        </>
      ) : (
        <EmptyState title={t("apps.missing.title")} body={t("apps.missing.body")} />
      )}
    </View>
  );
}
