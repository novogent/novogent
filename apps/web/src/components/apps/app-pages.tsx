import type { AppSummary } from "@novogent/api/schemas/apps";
import { useTranslation } from "@novogent/i18n";
import { FilterPills } from "@novogent/ui/components/filter-pills";

import { railAppPage } from "@/components/shell/rail-pages";

/** The pages an app lists as pills over its frame, its home first; nothing for an app of one page. */
export function AppPages({
  app,
  page,
  onPage,
  className,
}: {
  app: AppSummary;
  page: string;
  onPage: (page: string) => void;
  className: string;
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
      reset={null}
      onChange={onPage}
      className={className}
    />
  );
}
