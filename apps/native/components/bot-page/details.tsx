import type { BotDetails, BusyInput } from "@novogent/api/schemas/bots";
import { useBusyInput } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { ChoiceList } from "@/components/choice-list";

/**
 * The technical facts behind a Bot, in their own section near the foot of its page: the words a
 * main screen never uses (AGENTS.md "Human words on main screens") live here, with what a message
 * sent while the Bot writes a reply does.
 */
export function BotDetailsSection({ details }: { details: BotDetails }) {
  const { t } = useTranslation();
  const rows: [string, string][] = [
    [t("botPage.details.profile"), details.bot.profileName],
    [t("botPage.details.model"), details.bot.model ?? t("botPage.details.none")],
    [t("botPage.details.service"), details.provider ?? t("botPage.details.none")],
    [t("botPage.details.skills"), String(details.skills)],
  ];
  return (
    <View className="gap-4">
      <ListGroup title={t("botPage.details.title")}>
        {rows.map(([label, value]) => (
          <View
            key={label}
            className="min-h-12 flex-row flex-wrap items-center justify-between gap-x-3 px-4 py-2"
          >
            <Text size="subhead" tone="ink-2">
              {label}
            </Text>
            <Text size="footnote" selectable className="shrink text-end">
              {value}
            </Text>
          </View>
        ))}
      </ListGroup>
      {details.busyInput ? (
        <BusyInputChoice botId={details.bot.id} saved={details.busyInput} />
      ) : null}
    </View>
  );
}

/** Picks what a message sent during a reply does. */
function BusyInputChoice({ botId, saved }: { botId: string; saved: BusyInput }) {
  return <ChoiceList {...useBusyInput(botId, saved)} />;
}
