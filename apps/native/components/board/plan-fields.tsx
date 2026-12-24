import { CARD_PRIORITIES, type CardPriority } from "@novogent/api/schemas/board";
import { dayKey } from "@novogent/core";
import type { Moment, Waitable } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Plus } from "lucide-react-native";
import { View } from "react-native";

import { DateField } from "@/components/date-field";
import { TimeField } from "@/components/time-field";

// What a task's form and its page share: how soon it is started, when and after which tasks.

/** How soon a Bot takes the task beside its others. */
export function PriorityChoice({
  value,
  onChange,
  surface,
}: {
  value: CardPriority;
  onChange: (value: CardPriority) => void;
  surface?: "card" | "ground";
}) {
  const { t } = useTranslation();
  return (
    <Segmented
      legend={t("board.priority.label")}
      value={value}
      onChange={onChange}
      surface={surface}
      options={CARD_PRIORITIES.map((each) => ({
        value: each,
        label: t(`board.priority.${each}`),
      }))}
    />
  );
}

/** The day and time a task is put off until. */
export function MomentFields({
  value,
  onChange,
}: {
  value: Moment;
  onChange: (value: Moment) => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <DateField
        testID="until-day"
        label={t("board.putOff.day")}
        value={value.day}
        min={dayKey(Date.now())}
        onChange={(day) => onChange({ ...value, day })}
      />
      <TimeField
        testID="until-time"
        label={t("board.putOff.time")}
        minutes={value.minutes}
        onChange={(minutes) => onChange({ ...value, minutes })}
      />
    </View>
  );
}

/** Picks one more task to wait for, from a list that opens with a search field once it is long. */
export function AddWait({
  cards,
  onAdd,
  disabled,
}: {
  cards: readonly Waitable[];
  onAdd: (card: Waitable) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  if (cards.length === 0) return null;
  return (
    <View className="items-start">
      <Select
        label={t("board.waits.add")}
        value={null}
        options={cards.map(({ id, title }) => ({ value: id, label: title }))}
        onChange={(id) => {
          const card = cards.find((each) => each.id === id);
          if (card) onAdd(card);
        }}
        trigger={(open) => (
          <Button testID="add-wait" variant="quiet" icon={Plus} disabled={disabled} onPress={open}>
            {t("board.waits.add")}
          </Button>
        )}
      />
    </View>
  );
}
