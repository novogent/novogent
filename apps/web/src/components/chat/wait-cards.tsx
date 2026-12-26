import { waitMaxMs, type Wait } from "@novogent/api/schemas/waits";
import { useChatWaits } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { AlertCircle, Clock, Hourglass } from "lucide-react";
import { useState } from "react";

import { PickMoment } from "@/components/for-you/later-menu";
import { Notice } from "@/components/states";

/**
 * What the Bot waits for in this chat, or when it comes back: each with its time, which whoever
 * asked for it can move, and a way to end it. It leaves by itself when the Bot goes on.
 */
export function WaitCards({
  botId,
  topic,
  name,
}: {
  botId: string;
  topic: string | null;
  name: string;
}) {
  const { t } = useTranslation();
  const { waits, move, cancel, bringBack, busy } = useChatWaits({ botId, topic, name });
  const [moving, setMoving] = useState<Pick<Wait, "id" | "kind"> | null>(null);
  if (waits.length === 0) return null;
  const hint = t(moving?.kind === "time" ? "chat.waits.hintTime" : "chat.waits.hint");
  return (
    <ul aria-label={t("chat.waits.list", { name })} className="flex flex-col gap-3">
      {waits.map((wait) => (
        <li key={wait.id}>
          <Notice
            icon={
              wait.state === "failed" || wait.state === "missed" ? (
                <AlertCircle />
              ) : wait.kind === "time" ? (
                <Clock />
              ) : (
                <Hourglass />
              )
            }
            data-wait={wait.state}
          >
            <p>{wait.text}</p>
            {wait.mine && wait.state !== "due" ? (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {wait.kind === "time" && wait.state !== "written" ? (
                  <Button
                    size="sm"
                    data-action="bring-back"
                    disabled={busy === wait.id}
                    onClick={() => bringBack(wait)}
                  >
                    {t("chat.waits.now")}
                  </Button>
                ) : null}
                {wait.state === "waiting" ? (
                  <Button
                    size="sm"
                    data-action="change-wait"
                    disabled={busy === wait.id}
                    onClick={() => setMoving(wait)}
                  >
                    {t("chat.waits.change")}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  data-action="cancel-wait"
                  disabled={busy === wait.id}
                  onClick={() => cancel(wait)}
                >
                  {t(wait.state === "waiting" ? "chat.waits.cancel" : "chat.waits.close")}
                </Button>
              </div>
            ) : null}
          </Notice>
        </li>
      ))}
      {moving ? (
        <PickMoment
          closes={Date.now() + waitMaxMs(moving.kind)}
          words={{
            title: t(moving.kind === "time" ? "chat.waits.pickTime" : "chat.waits.pickTitle"),
            save: t("chat.waits.save"),
            hint,
            tooLate: hint,
          }}
          onClose={() => setMoving(null)}
          onPick={(until) => {
            setMoving(null);
            move({ id: moving.id, until });
          }}
        />
      ) : null}
    </ul>
  );
}
