import { useTranslation } from "@novogent/i18n";
import { PanelTop } from "lucide-react";

import { AppIcon } from "@/components/apps/app-icon";

import type { RailEntry } from "./rail-pages";

/** Use the same names and marks on the rail and in the editor. */
export function useRailEntry() {
  const { t } = useTranslation();
  const label = (entry: RailEntry) =>
    entry.kind === "app"
      ? entry.app.title
      : entry.kind === "view"
        ? entry.view.title
        : t(entry.label);
  const icon = (entry: RailEntry, className?: string) => {
    if (entry.kind === "app") return <AppIcon mask={entry.app.iconMask} className={className} />;
    const Icon = entry.kind === "view" ? PanelTop : entry.icon;
    return <Icon className={className} strokeWidth={1.8} aria-hidden />;
  };
  return { label, icon };
}
