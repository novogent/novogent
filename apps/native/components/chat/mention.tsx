import { RawText as Text } from "@novogent/ui-native/components/text";
import { mentionRanges, type Mentionable, type RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { createContext, memo, type ReactNode, useContext } from "react";

import { BotFace } from "@/components/bot-face";
import { ShellContext } from "@/components/shell/shell-context";
import { go } from "@/lib/go";

/** A Bot that words can name: its handle where they were written and the hue its face wears. */
export interface MentionMember extends Mentionable {
  hue: number;
}

const NONE: readonly MentionMember[] = [];

/**
 * The Bots the words below may name when not the company's (the roster's): a group's, with its own
 * handles. A list keeps its identity across renders, so its matcher is built once.
 */
export const Mentions = createContext<readonly MentionMember[] | null>(null);

/** Words that are already a link name no Bot: one press cannot open two things. */
export function WithoutMentions({ children }: { children: ReactNode }) {
  return <Mentions.Provider value={NONE}>{children}</Mentions.Provider>;
}

type Rows = readonly RosterRow[];
/** One list for every message on a screen, made once for each roster. */
const lists = new WeakMap<Rows, readonly MentionMember[]>();
function companyMentions(rows: Rows): readonly MentionMember[] {
  const known = lists.get(rows);
  if (known) return known;
  const made = rows.map(({ id, bot }): MentionMember => ({
    id,
    name: bot.name,
    handle: id,
    hue: hueForBot(bot),
  }));
  lists.set(rows, made);
  return made;
}

/** Words with each Bot they mention ("@Morgan") as its face and its name, opening its chat. */
export const MentionText = memo(function MentionText({ text }: { text: string }) {
  if (!text.includes("@")) return text;
  return <Named text={text} />;
});

function Named({ text }: { text: string }) {
  const scoped = useContext(Mentions);
  const rows = useContext(ShellContext)?.roster.rows;
  const ranges = mentionRanges(text, scoped ?? (rows ? companyMentions(rows) : NONE));
  if (ranges.length === 0) return text;
  const out: ReactNode[] = [];
  let at = 0;
  for (const range of ranges) {
    out.push(text.slice(at, range.start));
    out.push(
      range.member ? (
        <BotMention key={range.start} member={range.member} />
      ) : (
        <Text key={range.start} className="font-strong">
          {text.slice(range.start, range.end)}
        </Text>
      ),
    );
    at = range.end;
  }
  out.push(text.slice(at));
  return out;
}

/** A Bot the roster does not hold (taken off since) is its face and name alone. */
function BotMention({ member }: { member: MentionMember }) {
  const { t } = useTranslation();
  const row = useContext(ShellContext)?.roster.rows.find((each) => each.id === member.id);
  const body = (
    <>
      <BotFace botId={member.id} hue={member.hue} size={18} still /> {member.name}
    </>
  );
  if (!row) return <Text className="font-strong">{body}</Text>;
  return (
    <Text
      accessibilityRole="link"
      accessibilityLabel={t("roster.now.open", {
        name: member.name,
        state: t(`botState.${row.face}`),
      })}
      onPress={() => go(`/bots/${member.id}`)}
      suppressHighlighting
      className="font-strong"
    >
      {body}
    </Text>
  );
}
