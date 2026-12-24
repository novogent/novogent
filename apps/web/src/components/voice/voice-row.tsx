import { useVoiceName, useVoiceStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { AudioLines } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";

import { ButtonRow, Tile } from "@/components/settings/list";

import { VoiceSheet } from "./voice-sheet";

/** Settings opens the voice sheet for the named Bot on the selected computer. */
export function VoiceRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const status = useVoiceStatus(botId);
  const detail = useVoiceName(status.data);
  return (
    <>
      <ButtonRow
        id="settings-voice"
        onClick={() => setOpen(true)}
        icon={
          <Tile>
            <AudioLines />
          </Tile>
        }
        title={t("voice.title")}
        subtitle={name}
        {...(detail ? { detail } : {})}
        chevron
      />
      {createPortal(
        <VoiceSheet open={open} onOpenChange={setOpen} botId={botId} name={name} />,
        document.body,
      )}
    </>
  );
}
