import { useKeepAwake } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { ChoiceList } from "@/components/choice-list";

import { NoteRow } from "./server-parts";

/**
 * Whether the server keeps its computer awake: off, while Bots work or always, with whether it
 * holds it awake now. In a container the computer is not the server's to hold, and the page says so.
 */
export function KeepAwake({ home }: { home: string }) {
  const { t } = useTranslation();
  const { query, busy, value, options, set, line } = useKeepAwake(home);
  if (query.isError || query.isPaused)
    return <LoadError message={t("settings.loadError")} onRetry={() => void query.refetch()} />;
  if (query.isPending) return <ListSkeleton rows={3} />;
  if (!query.data.applies)
    return (
      <ListGroup>
        <NoteRow title={t("settings.keepAwake.title")}>{t("settings.keepAwake.notHere")}</NoteRow>
      </ListGroup>
    );
  return (
    <View testID="keep-awake" accessibilityState={{ busy }} className="gap-1.5">
      <ChoiceList
        legend={t("settings.keepAwake.title")}
        value={value}
        options={options}
        onChange={set}
      />
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="px-1">
        {line}
      </Text>
    </View>
  );
}
