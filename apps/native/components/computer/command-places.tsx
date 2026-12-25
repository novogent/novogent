import { useCommandPlaces } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { ChoiceList } from "@/components/choice-list";
import { OwnComputerNotice } from "@/components/company/work-place";

/**
 * Where the Bot runs its commands: this server, a container or a cloud sandbox Hermes offers, each
 * with whether it is ready or what it still needs. The owner moves the Bot to a ready place; the
 * other Bots keep theirs, and everyone else reads the choice.
 */
export function CommandPlaces({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { places, ownerOnly, change, value, options } = useCommandPlaces(botId, name);

  if (places.isPending) return null;
  if (!places.data)
    return (
      <LoadError
        message={t("computer.commands.loadError", { name })}
        onRetry={() => void places.refetch()}
      />
    );
  return (
    <View testID="command-places" className="gap-3">
      <OwnComputerNotice />
      <ChoiceList
        legend={t("computer.commands.title", { name })}
        value={value}
        options={options.map(({ note, stuck, ...option }) => ({
          ...option,
          note: note ? (
            <Text size="footnote" tone={stuck ? "danger" : "ink-2"}>
              {note}
            </Text>
          ) : undefined,
        }))}
        onChange={(place) => change.mutate({ botId, place })}
      />
      <Text size="footnote" tone="ink-2" className="px-4">
        {ownerOnly ? t("computer.commands.ownerOnly") : t("computer.commands.footer")}
      </Text>
    </View>
  );
}
