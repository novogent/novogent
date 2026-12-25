import type { WorthItem } from "@novogent/api/schemas/worth";
import { useWorthALook, useWorthItem } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { ListGroup } from "@/components/settings/list";
import { useBotNames } from "@/lib/use-bot-names";

/** Work that costs and nobody seems to use, at the top of the usage page; nothing when all is used. */
export function WorthALook() {
  const { t } = useTranslation();
  const found = useWorthALook();
  if (!found.data?.length) return null;
  return (
    <div id="worth-a-look">
      <ListGroup title={t("company.usage.worth.title")} footer={t("company.usage.worth.footer")}>
        {found.data.map((item) => (
          <WorthRow key={item.id} item={item} />
        ))}
      </ListGroup>
    </div>
  );
}

function WorthRow({ item }: { item: WorthItem }) {
  const { t } = useTranslation();
  const { may } = useBotRights(item.botId);
  const { name, bot, line, message, busy, pausing, pause, leave } = useWorthItem(
    item,
    useBotNames(),
  );
  return (
    <li
      data-worth={item.kind}
      data-routine={item.routine?.id}
      className="flex flex-col gap-3 px-4 py-3.5 not-first:separator-t"
    >
      <div className="flex min-w-0 items-center gap-3">
        <BotFace botId={item.botId} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-body">
            {item.routine ? (
              <Link
                to="/bots/$botId/routines/$routineId"
                params={{ botId: item.botId, routineId: item.routine.id }}
                className="rounded-sm hover:underline"
              >
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          {bot ? <p className="truncate text-footnote text-ink-2">{bot}</p> : null}
        </div>
      </div>
      <p className="text-subhead text-pretty tabular-nums">{line}</p>
      <div className="flex flex-wrap gap-2">
        {may("message") ? (
          <Link
            to="/bots/$botId"
            params={{ botId: item.botId }}
            search={{ text: message }}
            data-action="worth-fix"
            className={buttonVariants({ size: "sm", variant: "primary" })}
          >
            {t("company.usage.worth.fix")}
          </Link>
        ) : null}
        <Button size="sm" data-action="worth-pause" busy={pausing} disabled={busy} onClick={pause}>
          {t("company.usage.worth.pause")}
        </Button>
        <Button size="sm" data-action="worth-leave" disabled={busy} onClick={leave}>
          {t("company.usage.worth.leave")}
        </Button>
      </div>
    </li>
  );
}
