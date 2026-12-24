import { computerCardTagKey } from "@novogent/core";
import { useComputerStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { View } from "react-native";

import { go } from "@/lib/go";

import { ComputerPreview } from "./preview";
import { PAGE_VIEWER } from "./screen-stream";

/**
 * A Bot's computer inside its chat, under the steps that used it: the screen live while it is on,
 * opening the live view on a press. Nothing while the computer is off or this Hermes has none, so a
 * chat shows it only where it helps.
 */
export function ComputerCard({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { data } = useComputerStatus(botId, PAGE_VIEWER, 5000);
  if (data?.availability !== "available" || !data.running) return null;
  return (
    <View testID="computer-card" className="w-full max-w-xl">
      <ComputerPreview
        botId={botId}
        name={name}
        status={data}
        tag={t(computerCardTagKey(data))}
        onOpen={() => go(`/bots/${botId}/computer?watch=true`)}
      />
    </View>
  );
}
