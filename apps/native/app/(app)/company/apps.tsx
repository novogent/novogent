import type { AppSummary } from "@novogent/api/schemas/apps";
import { useCompanyApps, useRemoveApp } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowUpRight, Trash2 } from "lucide-react-native";
import { View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import { Beside, BesideHead } from "@/components/apps/beside";
import { AppDetail, AppList } from "@/components/apps/manage";
import { RecentChanges } from "@/components/company/changes";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

const SUBJECTS = ["app", "appAudience", "appRecord", "appUpload"] as const;

/**
 * The company's apps (ADR-028): what Bots published, where each comes from, what it may reach and
 * keep and what went wrong in it. A phone shows the list, and an app (`?app=`) as a page of its own;
 * where there is room the list and the apps' recent changes stand beside the open app. Removing asks
 * nothing: the change log brings the app back.
 */
export default function AppsRoute() {
  const { t } = useTranslation();
  const split = useRoomy();
  const search = useLocalSearchParams<{ app?: string }>();
  const list = useCompanyApps();
  const apps = list.data ?? [];
  const named = apps.find((app) => app.name === search.app);
  const open = split ? (named ?? apps[0]) : named;
  const remove = useRemoveApp(() =>
    split ? router.setParams({ app: undefined }) : back("/company/apps"),
  );
  const show = (name: string) => {
    if (split) router.setParams({ app: name });
    else go(`/company/apps?app=${encodeURIComponent(name)}`);
  };
  const openButton = (app: AppSummary) =>
    app.access.opens ? (
      <Button
        testID="open-app"
        variant="primary"
        icon={ArrowUpRight}
        onPress={() => go(`/apps/${app.name}`)}
      >
        {t("apps.open")}
      </Button>
    ) : undefined;

  if (!split && open)
    return (
      <Page
        title={open.title}
        intro={open.description || undefined}
        onBack={() => back("/company/apps")}
        action={openButton(open)}
        actions={
          open.access.removes ? (
            <IconButton
              testID="remove-app"
              icon={Trash2}
              variant="raised"
              label={t("apps.remove")}
              disabled={remove.isPending}
              onPress={() => remove.mutate(open)}
            />
          ) : undefined
        }
      >
        <AppDetail app={open} />
      </Page>
    );

  return (
    <Page
      title={t("apps.title")}
      intro={t("apps.intro")}
      onBack={() => back("/company")}
      full={split && open !== undefined}
    >
      {list.isPending ? (
        <ListSkeleton rows={3} />
      ) : list.isError ? (
        <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
      ) : apps.length === 0 ? (
        <EmptyState title={t("apps.empty.title")} body={t("apps.empty.body")} />
      ) : split && open ? (
        <Beside
          lists={
            <>
              <AppList apps={apps} current={open.name} onOpen={show} />
              <RecentChanges id="apps" title={t("apps.recentChanges")} subjects={SUBJECTS} />
            </>
          }
        >
          <BesideHead
            leading={
              <View className="size-11 items-center justify-center rounded-xl bg-elevated shadow-card">
                <AppIcon mask={open.iconMask} size={20} color="--color-ink" />
              </View>
            }
            title={open.title}
            about={open.description}
            actions={
              <>
                {open.access.removes ? (
                  <Button
                    testID="remove-app"
                    variant="quiet"
                    size="sm"
                    icon={Trash2}
                    disabled={remove.isPending}
                    onPress={() => remove.mutate(open)}
                  >
                    {t("apps.remove")}
                  </Button>
                ) : null}
                {openButton(open)}
              </>
            }
          />
          <AppDetail key={open.name} app={open} />
        </Beside>
      ) : (
        <AppList apps={apps} current={null} onOpen={show} />
      )}
    </Page>
  );
}
