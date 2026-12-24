import type { ChatExportFormat } from "@novogent/api/schemas/chat";
import { exportFileName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useTopics } from "@novogent/core/queries";
import { useTopicName } from "@/components/topics/use-topics";
import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

const MIME: Record<ChatExportFormat, string> = {
  md: "text/markdown;charset=utf-8",
  html: "text/html;charset=utf-8",
  json: "application/json;charset=utf-8",
};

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
  const run = useMutation({
    mutationFn: () => client.bots.export({ botId, format, redact, ...(topic ? { topic } : {}) }),
    onSuccess: ({ content }) => {
      saveFile(
        new Blob([content], { type: MIME[format] }),
        exportFileName(t("chat.export.file", { name, chat }), format),
      );
      onOpenChange(false);
    },
    onError: (error) =>
      void toast.error(
        error instanceof ORPCError && error.code === "TOO_LARGE"
          ? t("chat.export.tooLarge")
          : error instanceof ORPCError && error.code === "EMPTY"
            ? t("chat.export.empty")
            : t("chat.export.failed"),
      ),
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
          onClick={() => run.mutate()}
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

/**
 * The chat's name for the file: the main chat, or the topic's title, archived ones too. The topic
 * lists are read only while `enabled`.
 */
function useChatName(botId: string, topic: string | null, enabled: boolean): string {
  const nameOf = useTopicName();
  const shown = useTopics(botId, { enabled: enabled && topic !== null });
  const listed = shown.data?.find((each) => each.id === topic);
  const archived = useTopics(botId, {
    archived: true,
    enabled: enabled && topic !== null && shown.isSuccess && !listed,
  });
  if (topic === null) return nameOf(null);
  return nameOf(listed ?? archived.data?.find((each) => each.id === topic) ?? { title: null });
}
