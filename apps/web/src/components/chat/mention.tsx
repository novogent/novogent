import type { NamedPerson } from "@novogent/api/schemas/groups";
import { mentionRanges, namedMarks, type Mentionable } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { createContext, memo, useContext, type CSSProperties, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { BotPeek } from "@/components/roster/face-peek";
import { ShellContext } from "@/components/shell/shell-context";

/** A Bot that words can name: its handle where they were written and the hue its face wears. */
export interface MentionMember extends Mentionable {
  hue: number;
}

const NONE: readonly MentionMember[] = [];

/**
 * The Bots the words below may name when not the company's (the app frame's list): a group's, with
 * its own handles. A list keeps its identity across renders, so its matcher is built once.
 */
export const Mentions = createContext<readonly MentionMember[] | null>(null);

/** The people the message below names, each by the word it names them with. */
export const NamedPeople = createContext<readonly NamedPerson[]>([]);

/** Words that are already a link name no Bot: a link inside a link cannot be followed. */
export function WithoutMentions({ children }: { children: ReactNode }) {
  return <Mentions.Provider value={NONE}>{children}</Mentions.Provider>;
}

/**
 * Words with each Bot they mention ("@Morgan") as its face and its name, opening what it does now,
 * and each person they name set off from the rest.
 */
export const MentionText = memo(function MentionText({ text }: { text: string }) {
  const scoped = useContext(Mentions);
  const company = useContext(ShellContext)?.mentions;
  const members = scoped ?? company ?? NONE;
  const people = useContext(NamedPeople);
  const bots = text.includes("@") ? mentionRanges(text, members, people) : [];
  const named = people.length > 0 ? namedMarks(text, people) : [];
  const ranges = [
    ...bots,
    ...named
      .filter(({ start, end }) => !bots.some((bot) => bot.start < end && start < bot.end))
      .map(({ start, end, person }) => ({ start, end, person: person.id })),
  ].sort((a, b) => a.start - b.start);
  if (ranges.length === 0) return text;
  const out: ReactNode[] = [];
  let at = 0;
  for (const range of ranges) {
    out.push(text.slice(at, range.start));
    out.push(
      "member" in range && range.member ? (
        <BotMention key={range.start} member={range.member} />
      ) : (
        <span
          key={range.start}
          {...("person" in range ? { "data-named": range.person } : {})}
          className={
            "person" in range ? "font-semibold underline underline-offset-3" : "font-medium"
          }
        >
          {text.slice(range.start, range.end)}
        </span>
      ),
    );
    at = range.end;
  }
  out.push(text.slice(at));
  return out;
});

/**
 * A mention opens the roster face's panel: the Bot's state, what it is doing now and the way to its
 * chat. A Bot the roster does not hold (taken off since) is its face and name alone.
 */
function BotMention({ member }: { member: MentionMember }) {
  const { t } = useTranslation();
  const row = useContext(ShellContext)?.roster.rows.find((each) => each.id === member.id);
  const style = { "--ng-mention-hue": member.hue } as CSSProperties;
  const body = (
    <>
      <BotFace botId={member.id} hue={member.hue} size={18} className="me-0.5 align-[-4px]" />
      {member.name}
    </>
  );
  if (!row) {
    return (
      <span className="mention font-medium whitespace-nowrap" style={style}>
        {body}
      </span>
    );
  }
  return (
    <BotPeek
      row={row}
      trigger={{
        "aria-label": t("roster.now.open", {
          name: member.name,
          state: t(`botState.${row.face}`),
        }),
        className:
          "mention inline cursor-pointer rounded-sm font-medium whitespace-nowrap underline-offset-3 hover:underline",
        style,
        children: body,
      }}
    />
  );
}
