import {
  activeMention,
  insertMention,
  mentionOptions,
  mentionWord,
  type AtThing,
  type SentThing,
} from "@novogent/core";
import { useNamedThings } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { FileText, ListTodo, MessagesSquare } from "lucide-react";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";

import { BotFace } from "@/components/bot-face";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";

import type { MentionMember } from "./mention";
import { useChatPlace } from "./pane";

export const THING_ICONS = { topic: MessagesSquare, card: ListTodo, file: FileText } as const;
const BOTS_SHOWN = 5;

type Option = { kind: "bot"; id: string; member: MentionMember } | AtThing;

/**
 * The list a typed "@" opens over a Bot's message box: Bots, then the person's topics with this Bot,
 * its tasks and its files. A Bot is named in the words; anything else also leaves a chip that holds
 * its id, so two of the same name are not mixed up.
 */
export function useAtList({
  id,
  botId,
  topic,
  draft,
  off,
  onText,
  onThing,
}: {
  /** Names the list and its rows on the page. */
  id: string;
  botId: string;
  topic: string | null;
  draft: string;
  /** Nothing can be named here now: a sent message is edited, or the box takes no chips. */
  off: boolean;
  /** Puts the text in the box with the caret at `caret`. */
  onText: (text: string, caret: number) => void;
  onThing: (thing: SentThing) => void;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { mentions } = useShell();
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const found = off || draft.startsWith("/") ? null : activeMention(draft, caret);
  const at = found && found.start !== closedAt ? found : null;
  const query = at?.query ?? null;
  const things = useNamedThings(botId, topic, query);
  const members = useMemo(() => mentions.filter((each) => each.id !== botId), [mentions, botId]);
  const bots: Option[] =
    query === null
      ? []
      : mentionOptions(query, members)
          .flatMap((option) =>
            option.kind === "member"
              ? [{ kind: "bot" as const, id: option.member.id, member: option.member }]
              : [],
          )
          .slice(0, BOTS_SHOWN);
  const groups = (
    [
      ["bots", bots],
      ["topics", things.topics],
      ["cards", things.cards],
      ["files", things.files],
    ] as const
  ).filter(([, options]) => options.length > 0);
  const options: Option[] = groups.flatMap(([, each]) => [...each]);
  const open = at !== null && options.length > 0;
  const shown = Math.min(active, options.length - 1);
  useEffect(() => setActive(0), [query]);

  const pick = (option: Option) => {
    if (!at) return;
    if (option.kind === "bot") {
      const next = insertMention(
        draft,
        { start: at.start, caret },
        mentionWord(option.member, members),
      );
      setCaret(next.caret);
      return onText(next.text, next.caret);
    }
    const { kind, id: thingId, botId: of, label } = option;
    const after = draft.slice(caret);
    const said = `${label.replace(/\s+/g, " ").trim()}${after.startsWith(" ") ? "" : " "}`;
    const next = at.start + said.length;
    setCaret(next);
    onText(draft.slice(0, at.start) + said + after, next);
    onThing({ kind, id: thingId, botId: of, label });
  };

  /** Whether the open list took the key. */
  const onKey = (event: KeyboardEvent<HTMLElement>): boolean => {
    if (!open) return false;
    const chosen = options[shown];
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : options.length - 1;
      setActive((shown + step) % options.length);
    } else if ((event.key === "Enter" || event.key === "Tab") && chosen) pick(chosen);
    else if (event.key === "Escape") {
      event.stopPropagation();
      setClosedAt(at.start);
    } else return false;
    event.preventDefault();
    return true;
  };

  const now = Date.now();
  const list = open ? (
    <ul
      id={id}
      role="listbox"
      data-at-list
      aria-label={t("chat.named.list")}
      className="glass absolute inset-x-0 bottom-full z-10 mb-2 max-h-[min(20.5rem,42dvh)] overflow-y-auto rounded-xl p-1.5 shadow-float"
    >
      {groups.map(([name, each]) => (
        <li key={name} role="group" aria-label={t(`chat.named.${name}`)}>
          <p aria-hidden className="px-3 pt-1.5 pb-1 text-caption font-medium text-ink-2">
            {t(`chat.named.${name}`)}
          </p>
          <ul role="none">
            {each.map((option) => {
              const place = options.indexOf(option);
              const Icon = option.kind === "bot" ? null : THING_ICONS[option.kind];
              return (
                <li
                  key={option.id}
                  id={`${id}-${place}`}
                  role="option"
                  data-at={option.kind}
                  aria-selected={place === shown}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(option);
                  }}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-subhead",
                    place === shown && "bg-fill-2",
                  )}
                >
                  {option.kind === "bot" ? (
                    <BotFace botId={option.id} hue={option.member.hue} size={24} />
                  ) : Icon ? (
                    <Icon aria-hidden className="mx-1 size-4 flex-none text-ink-2" />
                  ) : null}
                  <span dir="auto" className="min-w-0 flex-1 truncate font-medium">
                    {option.kind === "bot" ? option.member.name : option.label}
                  </span>
                  {option.kind !== "bot" && option.at !== null ? (
                    <span className="flex-none text-caption text-ink-2 tabular-nums">
                      {words.time(option.at, now)}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  ) : null;

  return {
    list,
    /** The open list as the field names it for a screen reader. */
    field: open ? { id, active: `${id}-${shown}` } : undefined,
    onKey,
    onCaret: setCaret,
    /** The words changed, so an "@" closed before opens again. */
    onType: (to: number) => {
      setCaret(to);
      setClosedAt(null);
    },
    onBlur: () => setClosedAt(found?.start ?? null),
  };
}

const look =
  "inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-xl bg-fill-1 px-3 text-footnote no-underline pointer-coarse:min-h-11";

/** What a sent message names, each opening the thing itself. */
export function SentThings({ things }: { things: readonly SentThing[] }) {
  const { t } = useTranslation();
  const place = useChatPlace();
  return (
    <ul aria-label={t("chat.named.sent")} className="mt-2 flex flex-wrap gap-1.5">
      {things.map(({ kind, id, botId, label }) => {
        const Icon = THING_ICONS[kind];
        const body = (
          <>
            <Icon aria-hidden className="size-3.5 flex-none" />
            <span dir="auto" className="truncate">
              {label}
            </span>
          </>
        );
        return (
          <li key={`${kind}:${id}`} data-sent-thing={kind} className="max-w-full min-w-0">
            {kind === "topic" ? (
              <Link {...place({ botId, topic: id })} className={look}>
                {body}
              </Link>
            ) : kind === "card" ? (
              <Link to="/board/$cardId" params={{ cardId: id }} className={look}>
                {body}
              </Link>
            ) : (
              <Link to="/files/view" search={{ path: id }} className={look}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
