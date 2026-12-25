import { WAIT_MAX_MS } from "@novogent/api/schemas/waits";
import { useWaits } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { AlertCircle, Hourglass } from "lucide-react";
import { useState } from "react";

import { PickMoment } from "@/components/for-you/later-menu";
import { Notice } from "@/components/states";

/**
 * What the Bot waits for in this chat: each with its deadline, which whoever asked for it can move,
 * and a way to end it. It leaves by itself when the Bot goes on.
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
  const { waits, move, cancel, busy } = useWaits({ botId, topic, name });
  const [moving, setMoving] = useState<string | null>(null);
  if (waits.length === 0) return null;
  return (
    <ul aria-label={t("chat.waits.list", { name })} className="flex flex-col gap-3">
      {waits.map((wait) => (
        <li key={wait.id}>
          <Notice
            icon={wait.state === "failed" ? <AlertCircle /> : <Hourglass />}
            data-wait={wait.state}
          >
            <p>{wait.text}</p>
            {wait.mine && wait.state !== "due" ? (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {wait.state === "waiting" ? (
                  <Button
                    size="sm"
                    data-action="change-wait"
                    disabled={busy === wait.id}
                    onClick={() => setMoving(wait.id)}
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
                  {t(wait.state === "failed" ? "chat.waits.close" : "chat.waits.cancel")}
                </Button>
              </div>
            ) : null}
          </Notice>
        </li>
      ))}
      {moving ? (
        <PickMoment
          closes={Date.now() + WAIT_MAX_MS}
          words={{
            title: t("chat.waits.pickTitle"),
            save: t("chat.waits.save"),
            hint: t("chat.waits.hint"),
            tooLate: t("chat.waits.hint"),
          }}
          onClose={() => setMoving(null)}
          onPick={(until) => {
            setMoving(null);
            move({ id: moving, until });
          }}
        />
      ) : null}
    </ul>
  );
}
