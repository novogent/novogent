import type { RosterWork } from "@novogent/api/schemas/roster";
import type { RosterFace, RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@novogent/ui/components/popover";
import { cn } from "@novogent/ui/lib/utils";
import { Link, type LinkProps } from "@tanstack/react-router";
import {
  AlarmClock,
  ChevronRight,
  ListTodo,
  MessageCircle,
  MessagesSquare,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { useShell } from "@/components/shell/shell-context";

import { MachineLabel, MachineStatus, useRosterMachine } from "./machines";
import { useRosterWords } from "./words";

const WORK_ICONS: Record<RosterWork["kind"], LucideIcon> = {
  routine: AlarmClock,
  task: ListTodo,
  group: Users,
  chat: MessagesSquare,
};

const DOTS: Record<RosterFace, string> = {
  idle: "bg-ink-3",
  thinking: "bg-accent",
  working: "bg-accent",
  waiting: "bg-warning",
  done: "bg-success",
  offline: "bg-ink-3",
};

/** The panel a roster row's face opens, loaded on its first use (see `FacePeek`). */
export function FacePeekPopup({
  row,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { row: RosterRow }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const machine = useRosterMachine(row.id);
  const { groups } = useShell();
  const state = t(`botState.${row.face}`);
  const close = () => onOpenChange(false);
  const { chat, work } = row.now;
  const toChat = { to: "/bots/$botId", params: { botId: row.id } } as const;
  const groupName = (id: string | null) => groups.groups.find((group) => group.id === id)?.name;
  const quiet =
    row.face === "offline"
      ? t("roster.line.unreachable")
      : row.face === "done"
        ? t("roster.now.done")
        : t("roster.now.idle");

  return (
    // Modal, as the menus are: the page behind it rests while it is open.
    <Popover open={open} onOpenChange={onOpenChange} modal>
      <PopoverTrigger {...trigger} />
      <PopoverContent data-now={row.id}>
        <div className="px-2.5 pt-1.5 pb-2">
          <PopoverTitle className="truncate text-subhead font-semibold">
            {row.bot.name}
          </PopoverTitle>
          <MachineLabel machine={machine} />
          <MachineStatus machine={machine} />
          <p className="flex items-center gap-1.5 text-footnote text-ink-2">
            <span aria-hidden className={cn("size-2 flex-none rounded-full", DOTS[row.face])} />
            {state}
          </p>
        </div>
        <ul className="space-y-px">
          {chat ? (
            <NowItem
              icon={MessageCircle}
              line={chat.kind === "ask" ? words.need(chat.need) : words.activity(chat.activity)}
              detail={
                chat.kind === "ask" && chat.more > 0
                  ? t("roster.now.more", { count: chat.more })
                  : t("roster.now.inChat")
              }
              link={{ ...toChat, label: t("roster.now.openChat") }}
              onFollow={close}
              asking={chat.kind === "ask"}
            />
          ) : null}
          {work.map((each, index) => (
            <NowItem
              key={`${each.kind}-${index}`}
              icon={WORK_ICONS[each.kind]}
              line={words.work(each, groupName(each.groupId))}
              detail={
                each.waiting && !(each.kind === "chat" && each.topic)
                  ? t("roster.work.waitingThere")
                  : null
              }
              asking={each.kind === "chat" && each.topic !== undefined && each.waiting}
              link={
                each.kind === "chat" && each.topic
                  ? { ...toChat, search: { topic: each.topic }, label: t("roster.now.openChat") }
                  : each.kind === "routine"
                    ? {
                        to: "/bots/$botId/routines",
                        params: { botId: row.id },
                        label: t("roster.now.seeRoutines"),
                      }
                    : each.kind === "group" && each.groupId && groupName(each.groupId)
                      ? {
                          to: "/groups/$groupId",
                          params: { groupId: each.groupId },
                          label: t("roster.now.openGroup"),
                        }
                      : null
              }
              onFollow={close}
            />
          ))}
        </ul>
        {!chat && work.length === 0 ? (
          <p className="px-2.5 pb-2 text-subhead text-ink-2">{quiet}</p>
        ) : null}
        {chat ? null : (
          <Link
            {...toChat}
            onClick={close}
            className="pressable mt-1 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2.5 text-subhead font-medium text-accent hover:bg-fill-2"
          >
            {t("roster.now.openChat")}
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        )}
        {/* For keyboards and touch readers; it shows only while it has the focus. */}
        <PopoverClose className="sr-only rounded-lg px-2.5 text-subhead text-ink-2 focus-visible:not-sr-only focus-visible:mt-1 focus-visible:flex focus-visible:min-h-11 focus-visible:w-full focus-visible:items-center">
          {t("roster.now.close")}
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}

type NowLink = Pick<LinkProps, "to" | "params" | "search"> & { label: string };

function NowItem({
  icon: Icon,
  line,
  detail,
  link,
  onFollow,
  asking = false,
}: {
  icon: LucideIcon;
  line: string;
  detail: string | null;
  link: NowLink | null;
  onFollow: () => void;
  /** The Bot waits on the person: the line takes the accent, as on the roster row. */
  asking?: boolean;
}) {
  const body: ReactNode = (
    <>
      <span className="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent">
        <Icon aria-hidden className="size-4" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-subhead", asking ? "font-medium text-accent" : "text-ink")}>
          {line}
        </span>
        {detail ? <span className="block text-footnote text-ink-2">{detail}</span> : null}
      </span>
    </>
  );
  const shape = "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2";
  return (
    <li>
      {link ? (
        <Link
          to={link.to}
          params={link.params}
          search={link.search}
          onClick={onFollow}
          className={cn(shape, "pressable hover:bg-fill-2")}
        >
          {body}
          <span className="sr-only">{link.label}</span>
          <ChevronRight aria-hidden className="size-4 flex-none text-ink-3" />
        </Link>
      ) : (
        <div className={shape}>{body}</div>
      )}
    </li>
  );
}
