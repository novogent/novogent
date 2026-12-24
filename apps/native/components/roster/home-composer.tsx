import type { Bot } from "@novogent/api/schemas/bots";
import { type StagedFile, stagedInput } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { LayoutGrid } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";

import { Composer, type ComposerHandle, type SendWay } from "@/components/chat/composer";
import { useConnectionsNote } from "@/components/chat/composer-tools";
import { DictationButton } from "@/components/voice/dictation";
import { go } from "@/lib/go";
import { useAttachments } from "@/lib/upload";

/** The composer of the home's Bot: what is sent there opens its chat, where the reply comes. */
export function HomeComposer({ bot }: { bot: Pick<Bot, "id" | "name"> }) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const composer = useRef<ComposerHandle>(null);
  const [draft, setDraft] = useState("");
  // The words arrive after the recording ended, onto whatever the box holds by then.
  const written = useRef(draft);
  useEffect(() => {
    written.current = draft;
  }, [draft]);
  const at = { botId: bot.id, topic: null };
  const attached = useAttachments(at);
  const connections = useConnectionsNote(bot.id);

  const submit = (text: string, files: StagedFile[], how?: SendWay) => {
    const message = { ...at, text: text.trim(), ...stagedInput(files) };
    setDraft("");
    const sent = how === "background" ? client.bots.background(message) : client.bots.send(message);
    sent.then(
      () => go(`/bots/${bot.id}`),
      () => {
        setDraft(text);
        tell({ tone: "error", text: t("chat.sendFailed") });
      },
    );
  };

  return (
    <Composer
      ref={composer}
      botName={bot.name}
      placeholder={t("roster.pane.placeholder", { name: bot.name })}
      draft={draft}
      onDraft={setDraft}
      busy={false}
      editing={false}
      onStopEditing={() => undefined}
      attached={attached}
      onSubmit={submit}
      onStop={() => undefined}
      addItems={
        connections
          ? [
              {
                label: connections.label,
                icon: LayoutGrid,
                onPress: () => go(`/bots/${bot.id}/connections`),
              },
            ]
          : []
      }
      addDot={connections?.waiting === true}
      accessory={
        <DictationButton
          {...at}
          audience={null}
          onText={(text) => {
            const before = written.current.trimEnd();
            composer.current?.setText(before ? `${before} ${text}` : text);
          }}
        />
      }
    />
  );
}
