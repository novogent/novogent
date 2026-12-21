import { useBotNames } from "@/lib/use-bot-names";
import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import type { SelectOption } from "@novogent/ui/components/select";
import { useCallback, useMemo } from "react";

import { BotFace } from "@/components/bot-face";

/**
 * A Bot as a `Select` choice: its face, its name and what it is for under it, so a long list is
 * found by name or job and told apart at a glance.
 */
export function useBotOption(): (bot: Bot) => SelectOption<string> {
  const { t } = useTranslation();
  const name = useBotNames();
  return useCallback(
    (bot) => ({
      value: bot.id,
      label: name(bot.id) === bot.id ? bot.name : name(bot.id),
      detail: bot.description || (bot.isDefault ? t("bots.mainBot") : undefined),
      lead: <BotFace botId={bot.id} hue={hueForBot(bot)} size={24} still />,
    }),
    [t, name],
  );
}

/** The company's Bots as `Select` choices, as `useBotOption` draws each. */
export function useBotOptions(bots: readonly Bot[] | undefined): SelectOption<string>[] {
  const option = useBotOption();
  return useMemo(() => (bots ?? []).map(option), [bots, option]);
}
