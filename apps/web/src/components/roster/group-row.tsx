import { lastLine, type GroupRosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AtSign, Ellipsis, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { deferPopup } from "@/components/deferred-popup";
import { DeleteGroupConfirm } from "@/components/group/delete-confirm";
import { FaceStack } from "@/components/group/faces";
import { useShell } from "@/components/shell/shell-context";
import { authClient } from "@/lib/auth-client";
import { client } from "@/utils/orpc";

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
import { useLongPress } from "./use-long-press";
import { useRosterWords } from "./words";

const RowMenu = deferPopup("menu", () =>
  import("./group-row-menu-popup").then((module) => module.GroupRowMenuPopup),
);
/** What the "…" button covers under the pointer. */
const YIELDS =
  "transition-opacity duration-150 pointer-fine:group-hover/row:opacity-0 pointer-fine:group-has-[[data-group-menu]:focus-visible]/row:opacity-0 pointer-fine:group-has-[[data-group-menu][data-popup-open]]/row:opacity-0";

/**
 * One group chat on the roster, beside the Bots and in the same row box: its members' faces, its
 * name, when it last moved, and a line that says it is talking it over, that it needs the person,
 * or what was last said. Its "…", a right click or a held
 * finger marks it as unread. A closed group opens nothing and only offers to be deleted.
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
  const [menu, setMenu] = useState(false);
  const press = useLongPress(() => setMenu(true));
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

  if (group.closed)
    return (
      <ClosedGroupRow
        id={group.id}
        name={group.name}
        faces={members}
        density={density}
        last={last}
      />
    );
  return (
    <div
      className="group/row relative"
      onContextMenu={(event) => {
        event.preventDefault();
        setMenu(true);
      }}
    >
      <Link
        to="/groups/$groupId"
        params={{ groupId: group.id }}
        aria-current={selected ? "page" : undefined}
        data-roster-group={group.id}
        {...press}
        className={cn(
          "relative flex w-full items-center text-start transition-colors duration-150 select-none [-webkit-touch-callout:none]",
          ROW_LINK[density],
          roomy ? "hover:bg-fill-1 active:bg-fill-2" : "active:bg-fill-2",
          !roomy && !selected && "hover:bg-fill-1/50",
          !roomy && selected && "bg-fill-1",
          menu && "bg-fill-2",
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
            <span className={cn(ROW_TIME[density], YIELDS)}>{words.time(row.at, now)}</span>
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
            {row.named ? <NamedMark className={YIELDS} /> : null}
            {row.unread ? <UnreadDot className={YIELDS} /> : null}
          </span>
        </span>
        {row.unread ? (
          <span className="sr-only">
            {t(row.named ? "groups.roster.named" : "groups.roster.unread")}
          </span>
        ) : null}
      </Link>
      <RowMenu
        groupId={group.id}
        open={menu}
        onOpenChange={setMenu}
        trigger={{
          "data-group-menu": group.id,
          "aria-label": t("roster.more", { name: group.name }),
          title: t("roster.more", { name: group.name }),
          className: cn(
            iconButtonVariants({ size: "sm" }),
            "absolute top-1/2 -translate-y-1/2 [&_svg]:size-4.5",
            "opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100",
            // A finger holds the row instead; the button stays in place only to anchor the menu.
            "pointer-coarse:pointer-events-none",
            roomy ? "end-3 size-9" : "end-2 size-8",
          ),
          children: <Ellipsis strokeWidth={2} aria-hidden />,
        }}
      />
    </div>
  );
}

/** Beside the unread dot of a group where somebody named the reader. */
function NamedMark({ className }: { className?: string }) {
  return (
    <span data-named-mark className={cn("flex-none text-accent", className)}>
      <AtSign aria-hidden strokeWidth={2.25} className="size-4" />
    </span>
  );
}

/** A group that lost a Bot: why it is closed, and deleting it, confirmed under the row. */
function ClosedGroupRow({
  id,
  name,
  faces,
  density,
  last,
}: {
  id: string;
  name: string;
  faces: readonly { id: string; hue: number }[];
  density: Density;
  last: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const roomy = density === "roomy";
  return (
    <div data-closed-group={id}>
      <div className={cn("flex w-full items-center", ROW_LINK[density])}>
        <FaceStack
          size={ROW_ART[density]}
          className={cn(roomy && "my-2.5")}
          faces={faces.map((face) => ({ id: face.id, hue: face.hue, state: "offline" }))}
        />
        <div
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 self-stretch",
            roomy && !last && "hairline-b",
          )}
        >
          <div
            className={cn(
              "flex min-w-0 flex-1 flex-col justify-center",
              ROW_TEXT[density],
              roomy && "py-2",
            )}
          >
            <span className={cn(ROW_NAME[density], "text-ink-2")}>{name}</span>
            {/* It wraps in a narrow list, because the reason is all this row has to say. */}
            <span className={cn("text-footnote text-ink-2", !roomy && "compact:text-subhead")}>
              {t("groups.roster.closed")}
            </span>
          </div>
          <IconButton
            size="sm"
            label={t("groups.roster.delete", { name })}
            data-delete-closed={id}
            aria-expanded={confirming}
            onClick={() => setConfirming((open) => !open)}
          >
            <Trash2 aria-hidden />
          </IconButton>
        </div>
      </div>
      {confirming ? (
        <DeleteGroupConfirm
          confirmId={`closed-group-delete-${id}`}
          returnTo={`[data-delete-closed="${CSS.escape(id)}"]`}
          className="m-2"
          onCancel={() => setConfirming(false)}
          onDelete={async () => {
            await client.groups.remove({ groupId: id });
            toast(t("groups.sheet.deleted", { name }));
            void queryClient.invalidateQueries();
          }}
        />
      ) : null}
    </div>
  );
}
