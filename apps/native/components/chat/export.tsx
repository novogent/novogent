import type { ChatExportFormat } from "@novogent/api/schemas/chat";
import { useApi, useChatExport, useChatName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { shareAsync } from "expo-sharing";
import { Download } from "lucide-react-native";
import { useRef, useState } from "react";
import { View } from "react-native";

import { givenFile } from "@/lib/temporary-files";

/**
 * Saves or shares a chat (the Bot Chat or a topic) as a file in Markdown, HTML or JSON, as Hermes
 * renders it, named after the Bot and the chat. Secrets are hidden in the file unless the person
 * turns that off for this export; a refused export says why and saves nothing.
 */
export function ExportSheet({
  open,
  onOpenChange,
  botId,
  topic,
  name,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  botId: string;
  topic: string | null;
  /** The Bot's name. */
  name: string;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const chat = useChatName(botId, topic, open);
  const [format, setFormat] = useState<ChatExportFormat>("md");
  const [redact, setRedact] = useState(true);
  /** The written file, shared once the sheet has left: iOS opens no share sheet over it. */
  const ready = useRef<{ uri: string; name: string; type: string } | null>(null);
  const run = useChatExport({
    botId,
    topic,
    name,
    chat,
    onFile: (file) => {
      void givenFile(file.name, async (place) => place.write(file.content)).then(
        ({ uri }) => {
          ready.current = { uri, name: file.name, type: file.type };
          onOpenChange(false);
        },
        () => tell({ tone: "error", text: t("files.downloadFailed", { name: file.name }) }),
      );
    },
  });
  const share = () => {
    const file = ready.current;
    ready.current = null;
    if (!file) return;
    shareAsync(file.uri, {
      dialogTitle: file.name,
      mimeType: file.type.split(";")[0] ?? file.type,
    }).catch(() => tell({ tone: "error", text: t("files.downloadFailed", { name: file.name }) }));
  };
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      onGone={share}
      title={t("chat.export.title")}
      footer={
        <Button
          testID="export-save"
          variant="primary"
          size="lg"
          icon={Download}
          busy={run.isPending}
          onPress={() => run.mutate({ format, redact })}
        >
          {t("phone.files.share")}
        </Button>
      }
    >
      <View className="gap-5 px-5">
        <Text size="subhead" tone="ink-2">
          {t("chat.export.description", { chat, name })}
        </Text>
        <Segmented
          legend={t("chat.export.format")}
          value={format}
          onChange={setFormat}
          options={[
            { value: "md", label: t("chat.export.md") },
            { value: "html", label: t("chat.export.html") },
            { value: "json", label: t("chat.export.json") },
          ]}
        />
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-0.5">
            <Text>{t("chat.export.redact")}</Text>
            <Text size="footnote" tone="ink-2">
              {t("chat.export.redactHint")}
            </Text>
          </View>
          <Switch checked={redact} label={t("chat.export.redact")} onCheckedChange={setRedact} />
        </View>
      </View>
    </Sheet>
  );
}
