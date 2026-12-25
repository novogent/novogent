import type { PlacedWait } from "@novogent/api/schemas/waits";
import { useBotOf, useEveryWait, usePlacedWait } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { Button } from "@novogent/ui/components/button";
import { useId } from "react";

import { BotFace } from "@/components/bot-face";
import { ShowInChat } from "@/components/for-you/reminders";
import { LoadError } from "@/components/states";

/**
 * What Bots wait for in the person's chats and when they come back there, beside the routines, so
 * that everything that starts by itself is found on one page. Nothing while there is none.
 */
export function ChatWaits() {
  const { t } = useTranslation();
  const { waits, failed, retry } = useEveryWait();
  const heading = useId();
  if (failed)
    return <LoadError message={t("chat.waits.everywhereFailed")} onRetry={() => void retry()} />;
  if (waits.length === 0) return null;
  return (
    <section id="chat-waits" aria-labelledby={heading}>
      <h2 id={heading} className="font-heading text-body font-medium compact:text-title">
        {t("chat.waits.everywhere")}
      </h2>
      <p className="pb-2 text-footnote text-ink-2">{t("chat.waits.everywhereIntro")}</p>
      <ul className="card overflow-hidden">
        {waits.map((wait) => (
          <WaitRow key={wait.id} wait={wait} />
        ))}
      </ul>
    </section>
  );
}

function WaitRow({ wait }: { wait: PlacedWait }) {
  const { t } = useTranslation();
  const bot = useBotOf(wait.botId);
  const { text, cancel, busy } = usePlacedWait(wait, bot.name);
  return (
    <li
      data-wait={wait.state}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 not-first:separator-t"
    >
      <BotFace botId={wait.botId} hue={bot.hue} size={40} />
      <p className="min-w-40 flex-1 text-subhead text-pretty break-words">{text}</p>
      <div className="ms-auto flex gap-2">
        {wait.mine && wait.state === "waiting" ? (
          <Button size="sm" data-action="cancel-wait" disabled={busy} onClick={cancel}>
            {t("chat.waits.cancel")}
          </Button>
        ) : null}
        <ShowInChat
          chat={wait.topic === null ? wait.botId : `${wait.botId}/${wait.topic}`}
          rowId={null}
        />
      </div>
    </li>
  );
}
