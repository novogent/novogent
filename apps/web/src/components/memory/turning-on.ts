import { joinList, useTranslation } from "@novogent/i18n";
import { toast } from "sonner";

import { useBotNames } from "@/lib/use-bot-names";

/** The memory Bot's look when memory makes it: a calm blue, apart from the default hues. */
const KEEPER_HUE = 212;

/** The memory Bot memory makes when it is turned on, named in the person's language. */
export function useKeeperDraft() {
  const { t } = useTranslation();
  return () => ({
    name: t("memory.setup.keeperName"),
    role: t("memory.setup.keeperRole"),
    hue: KEEPER_HUE,
  });
}

/** Says which Bots a change did not reach, so the person knows to try again. */
export function useKeptNote() {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  return (failed: string[]) => {
    if (failed.length === 0) return;
    toast.warning(
      t("memory.setup.kept", {
        count: failed.length,
        names: joinList(failed.map(botName), i18n.language),
      }),
    );
  };
}
