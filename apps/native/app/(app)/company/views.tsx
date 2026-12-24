import type { ReadyViewEntry } from "@novogent/api/schemas/plans";
import { openView, useAddView, useCompanyViews, useRemoveView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { router, useLocalSearchParams } from "expo-router";
import { Plus, Trash2 } from "lucide-react-native";

import { Beside, BesideHead } from "@/components/apps/beside";
import { RecentChanges } from "@/components/company/changes";
import { ReadyViewDetail, ReadyViewList, ViewDetail, ViewList } from "@/components/company/views";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

const SUBJECTS = ["view"] as const;

/**
 * The views Bots registered to draw a reply's data (ADR-025), and under them the ready-made ones the
 * company can add. A phone shows the lists, and a view (`?view=`, `?ready=`) as a page of its own;
 * where there is room the lists and the views' recent changes stand beside the open view. Adding and
 * removing ask nothing: the change log undoes both, and drawn replies stay as they are.
 */
export default function ViewsRoute() {
  const { t } = useTranslation();
  const split = useRoomy();
  const search = useLocalSearchParams<{ view?: string; ready?: string }>();
  const company = useCompanyViews();
  const { list, views, ready, canRemove } = company;
  const { open, openReady } = openView(company, search, split);
  const add = useAddView((view) => router.setParams({ view, ready: undefined }));
  const remove = useRemoveView(() =>
    split ? router.setParams({ view: undefined, ready: undefined }) : back("/company/views"),
  );
  const show = (kind: "view" | "ready") => (name: string) => {
    if (split) router.setParams({ view: undefined, ready: undefined, [kind]: name });
    else go(`/company/views?${kind}=${encodeURIComponent(name)}`);
  };
  const addButton = (view: ReadyViewEntry, size: "md" | "lg") => (
    <Button
      testID="add-view"
      variant="primary"
      size={size}
      icon={Plus}
      busy={add.isPending}
      onPress={() => add.mutate(view)}
    >
      {t("views.ready.add")}
    </Button>
  );

  if (!split && open)
    return (
      <Page
        title={open.title}
        intro={open.use}
        onBack={() => back("/company/views")}
        actions={
          canRemove ? (
            <IconButton
              testID="remove-view"
              icon={Trash2}
              variant="raised"
              label={t("views.remove")}
              disabled={remove.isPending}
              onPress={() => remove.mutate(open)}
            />
          ) : undefined
        }
      >
        <ViewDetail view={open} />
      </Page>
    );

  if (!split && openReady)
    return (
      <Page title={openReady.title} intro={openReady.use} onBack={() => back("/company/views")}>
        <ReadyViewDetail view={openReady} />
        {addButton(openReady, "lg")}
      </Page>
    );

  const lists = (
    <>
      {views.length > 0 ? (
        <ViewList views={views} current={open?.name ?? null} onOpen={show("view")} />
      ) : split && openReady ? null : (
        <EmptyState title={t("views.empty")} />
      )}
      {ready.length > 0 ? (
        <ReadyViewList views={ready} current={openReady?.id ?? null} onOpen={show("ready")} />
      ) : null}
    </>
  );
  return (
    <Page
      title={t("views.title")}
      intro={t("views.intro")}
      onBack={() => back("/company")}
      full={split && (open ?? openReady) !== undefined}
    >
      {list.isPending ? (
        <ListSkeleton rows={3} />
      ) : list.isError ? (
        <LoadError message={t("views.loadError")} onRetry={() => void list.refetch()} />
      ) : split && (open || openReady) ? (
        <Beside
          lists={
            <>
              {lists}
              <RecentChanges id="views" title={t("views.recentChanges")} subjects={SUBJECTS} />
            </>
          }
        >
          {open ? (
            <>
              <BesideHead
                title={open.title}
                about={open.use}
                actions={
                  canRemove ? (
                    <Button
                      testID="remove-view"
                      variant="quiet"
                      size="sm"
                      icon={Trash2}
                      disabled={remove.isPending}
                      onPress={() => remove.mutate(open)}
                    >
                      {t("views.remove")}
                    </Button>
                  ) : undefined
                }
              />
              <ViewDetail key={open.name} view={open} />
            </>
          ) : openReady ? (
            <>
              <BesideHead
                title={openReady.title}
                about={openReady.use}
                actions={addButton(openReady, "md")}
              />
              <ReadyViewDetail key={openReady.id} view={openReady} />
            </>
          ) : null}
        </Beside>
      ) : (
        lists
      )}
    </Page>
  );
}
