import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { useTranslation } from "@novogent/i18n";
import { useCallback } from "react";

/**
 * Names a Bot that may be gone. A company Bot ID is for the server and never shown, while another
 * reference (a template's role, a Bot of a plan) is a word that names it.
 */
export function useSayBot(): (name: string | null | undefined, id: string) => string {
  const { t } = useTranslation();
  return useCallback(
    (name, id) => name ?? (COMPANY_BOT_ID.test(id) ? t("board.unknownBot") : id),
    [t],
  );
}

/** What a screen of one Bot calls it until the list of Bots names it. */
export const NAMELESS_BOT = "Bot";
