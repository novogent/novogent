import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { client } from "@/utils/orpc";

import { askTopicDelete, useDeleteTarget } from "./delete-target";
import { useRefreshTopics } from "@novogent/core/queries";
import { useLeaveTopic, useTopicName } from "./use-topics";

/** The one question before a topic is deleted, which cannot be undone. */
export function TopicDeleteSheet() {
  const target = useDeleteTarget();
  return target ? <Question key={target.topic.id} {...target} /> : null;
}

function Question({ botId, topic }: NonNullable<ReturnType<typeof useDeleteTarget>>) {
  const { t } = useTranslation();
  const name = useTopicName()(topic);
  const refresh = useRefreshTopics();
  const leave = useLeaveTopic(botId);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const close = () => askTopicDelete(null);
  const remove = async () => {
    setDeleting(true);
    setFailure(null);
    try {
      await client.topics.remove({ botId, topic: topic.id });
    } catch (error) {
      setDeleting(false);
      setFailure(
        error instanceof ORPCError && error.code === "CHAT_BUSY"
          ? t("topics.delete.busy")
          : t("topics.delete.failed"),
      );
      return;
    }
    close();
    leave(topic.id);
    void refresh(botId);
    toast(t("topics.delete.done", { name }));
  };

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next && !deleting) close();
      }}
      title={t("topics.delete.title", { name })}
      footer={
        <div className="flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
          <Button data-action="keep-topic" disabled={deleting} onClick={close}>
            {t("topics.delete.cancel")}
          </Button>
          <Button
            variant="danger"
            data-action="delete-topic-confirm"
            busy={deleting}
            onClick={() => void remove()}
          >
            {t("topics.delete.confirm")}
          </Button>
        </div>
      }
    >
      <p className="text-subhead text-pretty text-ink-2">
        {t(topic.audience ? "topics.delete.bodyShared" : "topics.delete.body")}
      </p>
      {failure ? (
        <p role="alert" className="mt-3 text-footnote text-danger">
          {failure}
        </p>
      ) : null}
    </Sheet>
  );
}
