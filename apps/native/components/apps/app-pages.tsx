import type { AppSummary } from "@novogent/api/schemas/apps";
import { railAppPage } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";

/** The pages an app lists as pills over its frame, its home first; nothing for an app of one page. */
export function AppPages({
  app,
  page,
  onPage,
}: {
  app: AppSummary;
  page: string;
  onPage: (page: string) => void;
}) {
  const { t } = useTranslation();
  if (app.pages.length === 0) return null;
  return (
    <FilterPills
      label={t("apps.pages", { app: app.title })}
      value={railAppPage(app.pages, page) ?? ""}
      options={[
        { value: "", label: app.title },
        ...app.pages.map((each) => ({ value: each.path, label: each.title })),
      ]}
      reset={false}
      onChange={onPage}
    />
  );
}
