import { lastLine, type GroupRosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import { FaceStack } from "@/components/group/faces";
import { useShell } from "@/components/shell/shell-context";
import { authClient } from "@/lib/auth-client";

import {
  ROW_ART,
  ROW_LINE,
  ROW_LINE_TEXT,
  ROW_LINK,
  ROW_NAME,
  ROW_TEXT,
  ROW_TIME,
  UnreadDot,
  type Density,
} from "./row";
import { useRosterWords } from "./words";

/**
 * One group chat on the roster, beside the Bots and in the same row box: its members' faces, its
 * name, when it last moved, and a line that says it is talking it over, that it needs the person,
 * or what was last said.
 */
export function GroupRowView({
  row,
  density,
  selected = false,
  last = false,
  now,
}: {
  row: GroupRosterRow;
  density: Density;
  selected?: boolean;
  last?: boolean;
  now: number;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster } = useShell();
  const roomy = density === "roomy";
  const { group } = row;
  const members = useMemo(
    () =>
      group.members.map((member) => {
        const bot = roster.rows.find((each) => each.id === member.botId)?.bot;
        return {
          id: member.botId,
          handle: member.handle,
          name: bot?.name ?? member.name,
          hue: hueForBot(bot ?? { id: member.botId }),
        };
      }),
    [group.members, roster.rows],
  );
  const said = lastLine(group.recent, members);
  const from = said?.from;
  const me = authClient.useSession().data?.user.id;
  const mine = from?.kind === "person" && (from.id === null || from.id === me);
  const speaker =
    from?.kind === "bot"
      ? (members.find((member) => member.id === from.botId)?.name ?? "")
      : (from?.name ?? "");
  const subtitle =
    row.face === "waiting"
      ? t("groups.roster.needsYou")
      : row.face === "working"
        ? t("groups.roster.talking")
        : said && mine
          ? t("groups.roster.you", { text: said.text })
          : said
            ? t("groups.roster.said", { name: speaker, text: said.text })
            : t("groups.roster.members", { count: group.members.length });

  return (
    <div className="group/row relative">
      <Link
        to="/groups/$groupId"
        params={{ groupId: group.id }}
        aria-current={selected ? "page" : undefined}
        data-roster-group={group.id}
        className={cn(
          "relative flex w-full items-center text-start transition-colors duration-150 select-none [-webkit-touch-callout:none]",
          ROW_LINK[density],
          roomy ? "hover:bg-fill-1 active:bg-fill-2" : "active:bg-fill-2",
          !roomy && !selected && "hover:bg-fill-1/50",
          !roomy && selected && "bg-fill-1",
        )}
      >
        <FaceStack
          size={ROW_ART[density]}
          className={cn(roomy && "my-2.5")}
          faces={members.map((member) => ({
            id: member.id,
            hue: member.hue,
            state: row.face === "idle" ? "idle" : row.face,
          }))}
        />
        <span
          className={cn(
            "flex min-w-0 flex-1 flex-col justify-center self-stretch",
            ROW_TEXT[density],
            roomy && !last && "hairline-b",
          )}
        >
          <span className="flex items-baseline gap-2">
            <span className={cn(ROW_NAME[density], "flex-1")}>{group.name}</span>
            <span className={ROW_TIME[density]}>{words.time(row.at, now)}</span>
          </span>
          <span className={ROW_LINE}>
            <span
              key={subtitle}
              className={cn(
                ROW_LINE_TEXT[density],
                row.face === "working"
                  ? "text-shimmer"
                  : row.face === "waiting"
                    ? "font-medium text-ink"
                    : "text-ink-2",
              )}
            >
              {subtitle}
            </span>
            {row.unread ? <UnreadDot /> : null}
          </span>
        </span>
        {row.unread ? <span className="sr-only">{t("groups.roster.unread")}</span> : null}
      </Link>
    </div>
  );
}
