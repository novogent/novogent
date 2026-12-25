import { useFirstTime } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { CircleCheck } from "lucide-react";
import { useState } from "react";

import { ButtonRow, LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";

import { useBotRights } from "./rights";
import { Sheet } from "./sheet";

/**
 * How often the Bot's work was accepted the first time this month; it opens the work that came
 * back. Nothing at all until somebody checked or returned some of it.
 */
export function FirstTime({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const found = useFirstTime(botId, useBotRights(botId).may("assign"));
  const [open, setOpen] = useState(false);
  if (!found) return null;
  const row = {
    id: "bot-first-time",
    icon: (
      <Tile>
        <CircleCheck />
      </Tile>
    ),
    title: found.line,
    subtitle: found.unchecked,
    wrap: true,
  };
  return (
    <>
      <ListGroup>
        {found.any ? (
          <ButtonRow {...row} onClick={() => setOpen(true)} chevron />
        ) : (
          <Row {...row} />
        )}
      </ListGroup>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("botPage.firstTime.returned")}
        description={found.line}
      >
        {found.returned.length > 0 ? (
          <ListGroup footer={found.unseen}>
            {found.returned.map(({ id, title, status }) => (
              <LinkRow
                key={id}
                to="/board/$cardId"
                params={{ cardId: id }}
                title={title}
                detail={t(`board.columns.${status}`)}
                wrap
              />
            ))}
          </ListGroup>
        ) : (
          <p className="px-1 text-subhead text-pretty text-ink-2">{found.unseen}</p>
        )}
      </Sheet>
    </>
  );
}
