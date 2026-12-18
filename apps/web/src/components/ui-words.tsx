import { useTranslation } from "@novogent/i18n";
import { UiWordsContext, type UiWords } from "@novogent/ui/hooks/use-ui-words";
import { useMemo, type ReactNode } from "react";

/** Gives the shared controls of `@novogent/ui` their words in the person's language. */
export function UiWordsProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const words = useMemo<UiWords>(
    () => ({ search: t("common.search"), noMatch: (query) => t("common.noMatch", { query }) }),
    [t],
  );
  return <UiWordsContext.Provider value={words}>{children}</UiWordsContext.Provider>;
}
