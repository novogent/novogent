import { useMachineLabels } from "@/components/roster/machines";
import type { DecisionView } from "@novogent/api/schemas/company";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

/** What a card waiting for the person asks of them: For you's filters and each card's lime tag. */
export type AskKind = "approval" | "question" | "permission";

export const ASK_KINDS = [
  "approval",
  "question",
  "permission",
] as const satisfies readonly AskKind[];

/** A company decision by what it asks: options to approve, one answer to pick, or a hand on its computer. */
export function decisionKind(view: Pick<DecisionView, "kind">): AskKind {
  if (view.kind === "takeover") return "permission";
  if (
    view.kind === "review" ||
    view.kind === "draft" ||
    view.kind === "change" ||
    view.kind === "rule"
  )
    return "approval";
  return "question";
}

/**
 * The drawn sizes of an ask card's words at both densities (the drawings give 14 px names, 13 and
 * 12 px lines and 15 px text on phones and in the wide frame alike).
 */
export const ASK_TEXT = {
  name: "text-subhead font-medium compact:text-body",
  title: "font-heading text-subhead font-medium compact:text-title",
  text: "text-subhead compact:text-title compact:font-normal",
  line: "text-footnote compact:text-subhead",
  small: "text-caption compact:text-footnote",
} as const;

/** A labelled button of an ask card: 44 px under a finger, 40 px and 14 px words with a mouse. */
export const ASK_BUTTON = "compact:h-10 compact:px-4.5 compact:text-body";

/** The lime tag naming what a card asks of the person, or other words in its place (a suggestion). */
export function AskTag({
  className,
  ...says
}: ({ kind: AskKind; label?: never } | { kind?: never; label: string }) & { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      data-ask={says.kind}
      className={cn(
        "inline-flex h-5.5 flex-none items-center rounded-full bg-highlight px-2 font-medium text-highlight-ink",
        ASK_TEXT.small,
        className,
      )}
    >
      {says.kind ? t(`roster.tag.${says.kind}`) : says.label}
    </span>
  );
}

/** The roster section a Bot is filed under, by its name; null for a Bot filed nowhere. */
export function useBotSection(botId: string | null): string | null {
  const { roster } = useShell();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const section = botId ? bots.data?.find((each) => each.id === botId)?.section : null;
  return section ? (roster.sections.find((each) => each.id === section)?.name ?? null) : null;
}

/**
 * The Bot a card speaks for: its name, its hue and the line under its name, the roster section
 * it is filed under and how long ago it asked.
 */
export function useAsker(botId: string | null, at: number | null) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const bot = botId ? bots.data?.find((each) => each.id === botId) : undefined;
  const labels = useMachineLabels(bots.data ?? []);
  const section = useBotSection(botId);
  const when = at === null ? null : words.time(at, Date.now());
  return {
    id: botId ?? "",
    name: bot ? (labels.get(bot.id)?.botName ?? bot.name) : (botId ?? t("common.loading")),
    hue: hueForBot(bot ?? { id: botId ?? "" }),
    meta: [section, when].filter(Boolean).join(" · "),
  };
}

/**
 * An ask as the permission card draws it: the asker's 40 px face beside its name, where it sits
 * and the tag, then what it asks in 15 px with its detail under it, and the answers lined up
 * with the words. `question` draws the question card instead: a 28 px face in one line with the
 * name, where it sits and the tag, the question as the heading, and the answers the card's width.
 * Every card that waits on a person (For you, a chat, the Hub) is drawn in it; `label` makes it a
 * named region, and `children` hold an answer form under the words.
 */
export function AskFrame({
  face,
  name,
  meta,
  kind,
  text,
  detail,
  status,
  actions,
  label,
  ask,
  question = false,
  children,
  className,
}: {
  face: ReactNode;
  name: ReactNode;
  meta: string;
  kind: AskKind;
  text: ReactNode;
  detail?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  label?: string;
  /** What a Bot's ask is, by Hermes's kind, on the region for the chat's own use. */
  ask?: string;
  question?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const Root = label ? "section" : "div";
  if (question)
    return (
      <Root
        aria-label={label}
        data-ask={ask}
        className={cn("block max-w-full card p-4", className)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex-none">{face}</span>
          <span className={cn("min-w-0 truncate", ASK_TEXT.name)}>{name}</span>
          <span className={cn("min-w-0 flex-1 truncate text-ink-2", ASK_TEXT.line)}>{meta}</span>
          <AskTag kind={kind} />
        </div>
        <div className="mt-3 font-heading text-title text-pretty break-words select-text">
          {text}
        </div>
        {detail ? (
          <div
            className={cn("mt-0.5 text-pretty break-words text-ink-2 select-text", ASK_TEXT.line)}
          >
            {detail}
          </div>
        ) : null}
        {status}
        {children ? <div className="mt-3">{children}</div> : null}
        {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
      </Root>
    );
  return (
    <Root
      aria-label={label}
      data-ask={ask}
      className={cn("block max-w-full card py-3.5 ps-4 pe-3.5", className)}
    >
      <div className="flex items-start gap-3">
        <span className="flex-none">{face}</span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={cn("min-w-0 truncate", ASK_TEXT.title)}>{name}</span>
            <span className={cn("min-w-0 flex-1 truncate text-ink-3", ASK_TEXT.small)}>{meta}</span>
            <AskTag kind={kind} />
          </div>
          <div className={cn("mt-1 text-pretty break-words select-text", ASK_TEXT.text)}>
            {text}
          </div>
          {detail ? (
            <div
              className={cn(
                "mt-0.5 text-pretty break-words whitespace-pre-line text-ink-2 select-text",
                ASK_TEXT.line,
              )}
            >
              {detail}
            </div>
          ) : null}
          {status}
        </div>
      </div>
      {children ? <div className="mt-3 ps-13">{children}</div> : null}
      {actions ? <div className="mt-3 flex flex-wrap gap-2 ps-13">{actions}</div> : null}
    </Root>
  );
}

/**
 * An answered card as the drawings close one: the face, what was done and what follows, and its
 * `action` (Undo) at the end of the line.
 */
export function AskDone({
  botId,
  hue,
  title,
  line,
  action,
  children,
  className,
}: {
  botId: string;
  hue: number;
  title: ReactNode;
  line?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div data-answered className={cn("max-w-full card", className)}>
      <div className="flex items-center gap-3 py-3 ps-3.5 pe-3">
        <BotFace botId={botId} hue={hue} size={40} state="done" />
        <span role="status" className="flex min-w-0 flex-1 flex-col">
          <span className={cn("text-pretty break-words", ASK_TEXT.title)}>{title}</span>
          {line ? (
            <span className={cn("text-pretty break-words text-ink-2", ASK_TEXT.line)}>{line}</span>
          ) : null}
        </span>
        {action ? <span className="flex-none">{action}</span> : null}
      </div>
      {children}
    </div>
  );
}
