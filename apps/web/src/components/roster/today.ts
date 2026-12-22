import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";

/** Today's weekday and date in the person's language ("Thursday, 17 December"), over the Bots. */
export function useToday(): string {
  const { i18n } = useTranslation();
  return dateFormat(i18n.resolvedLanguage ?? i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
}
