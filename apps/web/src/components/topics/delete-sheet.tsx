import { useTopicName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";

import { askTopicDelete, useDeleteTarget } from "./delete-target";
import { useTopicActions } from "./use-topics";

/** The one question before a topic is deleted, which cannot be undone. */
export function TopicDeleteSheet() {
  const target = useDeleteTarget();
  return target ? <Question key={target.topic.id} {...target} /> : null;
}

function Question({ botId, topic }: NonNullable<ReturnType<typeof useDeleteTarget>>) {
  const { t } = useTranslation();
  const name = useTopicName()(topic);
  const actions = useTopicActions(botId);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const close = () => askTopicDelete(null);
  const remove = async () => {
    setDeleting(true);
    setFailure(null);
    const problem = await actions.remove(topic);
    if (!problem) return close();
    setDeleting(false);
    setFailure(problem);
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
