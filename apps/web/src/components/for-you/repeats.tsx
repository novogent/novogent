import type { Repeat } from "@novogent/api/schemas/actions";
import { useRepeat } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { Repeat as RepeatIcon } from "lucide-react";

import { useBotRights } from "@/components/bot-page/rights";
import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/** The Bots that go on trying the same step, one card each: what was tried, and what to do about it. */
export function Repeats({ repeats }: { repeats: readonly Repeat[] }) {
  if (repeats.length === 0) return null;
  return (
    <ul id="for-you-repeats" className="flex flex-col gap-3">
      {repeats.map((repeat) => (
        <li key={`${repeat.botId}:${repeat.turn}`}>
          <RepeatCard repeat={repeat} />
        </li>
      ))}
    </ul>
  );
}

function RepeatCard({ repeat }: { repeat: Repeat }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const { may } = useBotRights(repeat.botId);
  const { title, lines, detail, draft, busy, stopping, stop, leave } = useRepeat(
    repeat,
    botName(repeat.botId),
  );
  return (
    <Notice
      tone="warning"
      icon={<RepeatIcon />}
      data-repeat={repeat.work?.kind ?? "chat"}
      data-bot={repeat.botId}
    >
      <h2 className="font-medium">{title}</h2>
      {lines.map((line) => (
        <p key={line} className="mt-0.5 break-words text-ink-2">
          {line}
        </p>
      ))}
      {detail ? (
        <p className="mt-0.5 line-clamp-2 break-words text-footnote text-ink-2">{detail}</p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          data-action="stop-repeat"
          busy={stopping}
          disabled={busy}
          onClick={stop}
        >
          {t("shell.forYou.repeat.stop")}
        </Button>
        {may("message") ? (
          <Link
            to="/bots/$botId"
            params={{ botId: repeat.botId }}
            search={{ text: draft, ...(repeat.topic ? { topic: repeat.topic } : {}) }}
            data-action="tell-repeat"
            className={buttonVariants({ size: "sm" })}
          >
            {t("shell.forYou.repeat.tell")}
          </Link>
        ) : null}
        <Button size="sm" data-action="leave-repeat" disabled={busy} onClick={leave}>
          {t("shell.forYou.repeat.leave")}
        </Button>
      </div>
    </Notice>
  );
}
