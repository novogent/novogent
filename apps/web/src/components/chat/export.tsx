import type { ChatExportFormat } from "@novogent/api/schemas/chat";
import { useChatExport, useChatName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { Download } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { saveFile } from "@/lib/save-file";

/**
 * Saves a chat (the Bot Chat or a topic) as a file in Markdown, HTML or JSON, as Hermes renders it,
 * named after the Bot and the chat. Secrets are hidden in the file unless the person turns that off
 * for this export; a refused export says why and saves nothing.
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
  const chat = useChatName(botId, topic, open);
  const hint = useId();
  const [format, setFormat] = useState<ChatExportFormat>("md");
  const [redact, setRedact] = useState(true);
  const run = useChatExport({
    botId,
    topic,
    name,
    chat,
    onFile: (file) => {
      saveFile(new Blob([file.content], { type: file.type }), file.name);
      onOpenChange(false);
    },
  });
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("chat.export.title")}
      description={t("chat.export.description", { chat, name })}
      footer={
        <Button
          variant="primary"
          size="lg"
          data-export="save"
          busy={run.isPending}
          onClick={() => run.mutate({ format, redact })}
        >
          <Download aria-hidden />
          {t("chat.export.save")}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Segmented
          legend={t("chat.export.format")}
          value={format}
          onChange={setFormat}
          options={[
            { value: "md", label: t("chat.export.md"), name: t("chat.export.md") },
            { value: "html", label: t("chat.export.html"), name: t("chat.export.html") },
            { value: "json", label: t("chat.export.json"), name: t("chat.export.json") },
          ]}
        />
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-body">{t("chat.export.redact")}</p>
            <p id={hint} className="text-footnote text-pretty text-ink-2">
              {t("chat.export.redactHint")}
            </p>
          </div>
          <Switch
            checked={redact}
            label={t("chat.export.redact")}
            describedBy={hint}
            onCheckedChange={setRedact}
          />
        </div>
      </div>
    </Sheet>
  );
}
