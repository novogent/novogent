import { prettyModel } from "@novogent/core";
import {
  LEAD_CHOICE,
  useHelpersChoice,
  useHelpersModel,
  usePickerOptions,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { ModelList } from "./model-list";

interface HelpersBot {
  id: string;
  name: string;
}

/** The row in the model sheet that names the helpers' model and opens its choice; for an owner. */
export function HelpersRow({ bot, onOpen }: { bot: HelpersBot; onOpen: () => void }) {
  const { t } = useTranslation();
  const { data } = useHelpersModel(bot.id);
  return (
    <ListGroup>
      <Row
        testID="helpers-model"
        title={t("models.helpers.title")}
        detail={
          data
            ? data.pick
              ? prettyModel(data.pick.model)
              : t("models.botsOwn", { name: bot.name })
            : undefined
        }
        opens
        onPress={onOpen}
      />
    </ListGroup>
  );
}

/** The model the helpers of a Bot work with: the Bot's own, or one of the connected services'. */
export function HelpersSheet({
  open,
  onOpenChange,
  bot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: HelpersBot;
}) {
  const { t } = useTranslation();
  const close = () => onOpenChange(false);
  return (
    <Sheet open={open} onClose={close} title={t("models.helpers.title")}>
      <View className="gap-6 px-4 pb-4">
        <Text size="subhead" tone="ink-2" className="px-1">
          {t("models.helpers.description")}
        </Text>
        <HelpersPicker bot={bot} onDone={close} />
      </View>
    </Sheet>
  );
}

function HelpersPicker({ bot, onDone }: { bot: HelpersBot; onDone: () => void }) {
  const { t } = useTranslation();
  const options = usePickerOptions(bot.id);
  const helpers = useHelpersModel(bot.id);
  const current = helpers.data?.pick ?? null;
  const { choose, saving } = useHelpersChoice(bot.id, current, onDone);

  if (options.isPending || helpers.isPending) return <ListSkeleton rows={4} />;
  if (!options.data || !helpers.data)
    return (
      <LoadError
        message={t("models.loadError")}
        onRetry={() => {
          void options.refetch();
          void helpers.refetch();
        }}
      />
    );
  return (
    <>
      <ModelList
        botId={bot.id}
        options={options.data}
        current={current}
        saving={saving}
        onPick={choose}
        onLeave={onDone}
        lead={{
          label: t("models.botsOwn", { name: bot.name }),
          selected: current === null,
          busy: saving === LEAD_CHOICE,
          onPick: () => choose(null),
        }}
      />
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("models.helpers.note")}
      </Text>
    </>
  );
}
