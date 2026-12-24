import { useVoiceName, useVoiceStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Row, Tile } from "@novogent/ui-native/components/list";
import { AudioLines } from "lucide-react-native";
import { useState } from "react";

import { VoiceSheet } from "./voice-sheet";

/** Settings opens the voice sheet for the named Bot. */
export function VoiceRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const status = useVoiceStatus(botId);
  return (
    <>
      <Row
        testID="settings-voice"
        leading={<Tile icon={AudioLines} />}
        title={t("voice.title")}
        subtitle={name}
        detail={useVoiceName(status.data)}
        opens
        onPress={() => setOpen(true)}
      />
      <VoiceSheet open={open} onOpenChange={setOpen} botId={botId} name={name} />
    </>
  );
}
