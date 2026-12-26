import type { LaterMessage } from "@novogent/api/schemas/later";
import { readableText } from "@novogent/core";
import { useLater, useLaterWhy, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { SendHorizontal } from "lucide-react";
import { toast } from "sonner";

import { useCopy } from "@/components/chat/use-copy";

import { ShowInChat, usePlaceName } from "./reminders";

/**
 * The person's messages for later that could not go, one card each with the reason, the way to the
 * chat, where it can be sent again, and its words to take elsewhere. Nobody else sees them.
 */
export function UnsentMessages({ messages }: { messages: readonly LaterMessage[] }) {
  const { t } = useTranslation();
  if (messages.length === 0) return null;
  return (
    <ul id="for-you-unsent" aria-label={t("chat.later.unsent")} className="flex flex-col gap-3">
      {messages.map((message) => (
        <UnsentMessage key={message.id} message={message} />
      ))}
    </ul>
  );
}

function UnsentMessage({ message }: { message: LaterMessage }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const why = useLaterWhy();
  const later = useLater();
  const { copy } = useCopy();
  const { id, chat, text, files, sendAt, problem } = message;
  const name = usePlaceName(chat);
  return (
    <li data-unsent={id} className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 flex-none place-items-center rounded-full bg-highlight text-highlight-ink"
        >
          <SendHorizontal className="size-4.5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-3 font-heading text-subhead font-medium text-pretty break-words compact:text-title">
            {readableText(text).trim() || text || files.map((file) => file.name).join(", ")}
          </p>
          <p className="mt-0.5 text-footnote text-pretty text-ink-2">
            {t("chat.later.unsentTo", { name, when: moment(sendAt), why: why(problem) })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          data-action="unsent-drop"
          busy={later.busy === id}
          onClick={() => later.remove(message)}
        >
          {t("chat.later.drop")}
        </Button>
        {text ? (
          <Button
            data-action="unsent-copy"
            onClick={() =>
              void copy(text).then((copied) => copied && toast(t("chat.later.copied")))
            }
          >
            {t("chat.later.copy")}
          </Button>
        ) : null}
        <ShowInChat chat={chat} rowId={null} />
      </div>
    </li>
  );
}
