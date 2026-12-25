import {
  BROUGHT_TEXT_MAX,
  broughtLineSchema,
  maskSecrets,
  plainLine,
  type BroughtCounts,
  type BroughtLeft,
  type BroughtLine,
} from "@novogent/api/schemas/bring-over";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  asQuote,
  readBrought,
  untickedAtFirst,
  withoutSecrets,
  type Brought,
  type Unticked,
} from "../index.ts";
import type { MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { useRefreshTopics } from "./topics.ts";

/** One line under review. */
export interface ReviewLine {
  id: number;
  line: BroughtLine;
  on: boolean;
  /** Why it starts without its tick. */
  why: Unticked | null;
  /** What is remembered already that is close to it but not the same. */
  near: string | null;
  /** Why the last try did not keep it. */
  left: BroughtLeft | null;
}

/** The lines on the page, the names of those left out for a key, and the words nobody placed. */
interface Review {
  items: ReviewLine[];
  withheld: string[];
  rest: string;
  /** When the Bot's draft they came from was made; null for a pasted answer. */
  draft: number | null;
}

const reviewOf = (
  lines: readonly BroughtLine[],
  { unread = [], rest = "", draft = null }: Partial<Brought> & { draft?: number | null },
): Review => {
  const { lines: kept, withheld } = withoutSecrets(lines);
  return {
    items: kept.map((line, id) => {
      const why = unread.includes(line) ? "time" : untickedAtFirst(line);
      return { id, line, why, on: why === null, near: null, left: null };
    }),
    withheld,
    rest: maskSecrets(rest),
    draft,
  };
};

/** The Bring over page's query, whose answer also says whether a last import can be taken back. */
export function useBringOverState() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.bringOver.state.queryOptions(), meta: { ownErrorState: true } });
}

/** What an import added, in one phrase: "14 facts, 2 ways to work and 1 paused routine". */
export function useBroughtWords() {
  const { t, i18n } = useTranslation();
  return (counts: BroughtCounts): string =>
    joinList(
      (["facts", "styles", "skills", "routines"] as const).flatMap((kind) =>
        counts[kind] > 0 ? [t(`bringOver.count.${kind}`, { count: counts[kind] })] : [],
      ),
      i18n.language,
    );
}

/**
 * Bringing over what another assistant knows: its answer is read into lines, each line is ticked,
 * edited or left out, and one press keeps the ticked ones or takes the last import back. Nothing
 * leaves the page before that. `mark` names the device in a message, and `open` gets the topic in
 * which a Bot sorts what could not be read here.
 */
export function useBringOver({
  mark,
  open,
}: {
  mark: MarkMessage;
  open: (botId: string, topic: string) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const refreshTopics = useRefreshTopics();
  const words = useBroughtWords();
  const state = useBringOverState();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // An import that kept a part already, so the rest joins it under one undo.
  const [begun, setBegun] = useState(false);
  const round = useRef(0);

  const refresh = () =>
    Promise.all(
      [
        orpc.bringOver.key(),
        orpc.memory.key(),
        orpc.rules.key(),
        orpc.routines.key(),
        orpc.abilities.key(),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );

  const show = (next: Review) => {
    setReview(next);
    setDone(null);
    setBegun(false);
    const mine = ++round.current;
    const texts = (kind: "fact" | "style") =>
      next.items.flatMap(({ id, line }) => (line.kind === kind ? [{ id, text: line.text }] : []));
    const facts = texts("fact");
    const styles = texts("style");
    if (facts.length + styles.length === 0) return;
    client.bringOver
      .known({
        facts: facts.map((each) => each.text),
        styles: styles.map((each) => each.text),
      })
      .then((known) => {
        if (round.current !== mine) return;
        const found = new Map([
          ...facts.map(({ id }, index) => [id, known.facts[index] ?? null] as const),
          ...styles.map(({ id }, index) => [id, known.styles[index] ?? null] as const),
        ]);
        setReview(
          (was) =>
            was && {
              ...was,
              items: was.items.map((item) => {
                const near = found.get(item.id);
                if (!near || (item.line.kind !== "fact" && item.line.kind !== "style")) return item;
                return plainLine(near) === plainLine(item.line.text)
                  ? { ...item, on: false, why: "known" }
                  : { ...item, near };
              }),
            },
        );
      })
      // The marks only help; the lines are complete without them.
      .catch(() => {});
  };

  // What a Bot sorted opens in place of an empty box, once, and never over a list being read.
  const draft = state.data?.draft ?? null;
  const shownDraft = useRef<number | null>(null);
  useEffect(() => {
    if (!draft || review || text || shownDraft.current === draft.at) return;
    shownDraft.current = draft.at;
    show(reviewOf(draft.lines, { draft: draft.at }));
  });

  const read = () => {
    const given = text.trim();
    if (!given) return setProblem(t("bringOver.empty"));
    if (given.length > BROUGHT_TEXT_MAX) return setProblem(t("bringOver.tooLong"));
    const brought = readBrought(given);
    setProblem(null);
    show(reviewOf(brought.lines, brought));
  };

  /** Puts a file's text in the box; `null` for one that could not be read. */
  const takeFile = (content: string | null) => {
    if (content === null || content.includes("\0")) return setProblem(t("bringOver.fileFailed"));
    setProblem(null);
    setText(content);
  };

  const change = (id: number, next: Partial<Pick<ReviewLine, "on" | "line">>) =>
    setReview(
      (was) =>
        was && {
          ...was,
          items: was.items.map((item) =>
            item.id === id ? { ...item, ...next, left: null } : item,
          ),
        },
    );

  const undo = useMutation({
    mutationFn: () => client.bringOver.undo(),
    onSuccess: ({ changed, waiting }) => {
      setDone(null);
      if (waiting === 0) {
        setBegun(false);
        // What a lost try may have kept is gone again, so its lines are asked for as before.
        setReview(
          (was) =>
            was && {
              ...was,
              items: was.items.map((item) =>
                item.why === "lost" ? { ...item, on: true, why: untickedAtFirst(item.line) } : item,
              ),
            },
        );
      }
      tell(
        waiting > 0
          ? { tone: "error", text: t("bringOver.undoWaiting", { count: waiting }) }
          : {
              tone: "success",
              text:
                changed > 0
                  ? t("bringOver.undoneExcept", { count: changed })
                  : t("bringOver.undone"),
            },
      );
      void refresh();
    },
    onError: () => {
      tell({ tone: "error", text: t("bringOver.undoFailed") });
      void refresh();
    },
  });

  // A line somebody emptied is one they do not want.
  const ticked =
    review?.items.filter((item) => item.on && broughtLineSchema.safeParse(item.line).success) ?? [];
  // The newest import before a try whose answer never came, while nobody could ask what it kept.
  const lost = useRef<{ at: number | null } | null>(null);
  const newest = async () => {
    const options = orpc.bringOver.state.queryOptions();
    const { last } = await queryClient.fetchQuery({ ...options, staleTime: 0, retry: false });
    return last?.at ?? null;
  };
  /** A lost try kept some of its lines: keeping them again would add them twice. */
  const keptSome = (items: readonly ReviewLine[]) => {
    const tried = new Set(items.map(({ id }) => id));
    lost.current = null;
    setBegun(true);
    setDone(null);
    setReview(
      (was) =>
        was && {
          ...was,
          items: was.items.map((item) =>
            tried.has(item.id) ? { ...item, on: false, why: "lost", left: null } : item,
          ),
        },
    );
    tell({ tone: "error", text: t("bringOver.keepCut") });
    void refresh();
  };
  const keep = useMutation({
    mutationFn: async ({
      items,
      botId,
    }: {
      items: ReviewLine[];
      botId: string | null;
      before: number | null;
    }) => {
      if (lost.current && (await newest()) !== lost.current.at) return null;
      lost.current = null;
      return client.bringOver.keep({
        lines: items.map(({ line }) => line),
        ...(botId ? { botId } : {}),
        names: {
          styles: t("bringOver.rule.styles"),
          facts: t("bringOver.rule.facts"),
          factsWhen: t("bringOver.rule.factsWhen"),
        },
        more: begun,
        ...(review?.draft ? { draft: review.draft } : {}),
      });
    },
    onSuccess: (kept, { items }) => {
      if (!kept) return keptSome(items);
      const { counts, left } = kept;
      const reasons = new Map(left.map(({ index, why }) => [items[index]?.id, why]));
      const all = words(counts);
      if (all) setBegun(true);
      setDone(all ? t("bringOver.done", { what: all }) : null);
      if (left.length > 0) {
        const tried = new Set(items.map(({ id }) => id));
        setReview(
          (was) =>
            was && {
              ...was,
              items: was.items.flatMap((item) => {
                if (!tried.has(item.id)) return [item];
                const why = reasons.get(item.id);
                return why ? [{ ...item, left: why }] : [];
              }),
            },
        );
      } else {
        // What nobody placed stays readable until the person leaves or sends it on.
        setReview((was) => (was?.rest ? { ...was, items: [], withheld: [] } : null));
        setText("");
      }
      void refresh();
    },
    onError: async (_error, { items, before }) => {
      const at = await newest().catch(() => undefined);
      if (at !== undefined && at !== before) return keptSome(items);
      lost.current = at === undefined ? { at: before } : null;
      tell({ tone: "error", text: t("bringOver.keepFailed") });
    },
  });

  const sortBy = useMutation({
    mutationFn: async ({ botId, given }: { botId: string; given: string }) => {
      const topic = (await client.topics.create({ botId })).id;
      const place = { botId, topic };
      await client.bots.send({
        ...place,
        // The quote keeps the other assistant's words apart from the person's own.
        text: [t("bringOver.sortMessage"), asQuote(maskSecrets(given))].join("\n\n"),
        ...(await mark(place)),
      });
      return place;
    },
    onSuccess: ({ botId, topic }) => {
      void refreshTopics(botId);
      open(botId, topic);
    },
    onError: () => tell({ tone: "error", text: t("bringOver.sortFailed") }),
  });

  return {
    state,
    text,
    setText: (next: string) => {
      setText(next);
      setProblem(null);
    },
    takeFile,
    problem,
    read,
    review,
    change,
    /** Back to the box, with the pasted text in it; what a Bot sorted is dropped. */
    startOver: () => {
      setReview(null);
      setDone(null);
      if (review?.draft)
        void client.bringOver.leave({ draft: review.draft }).then(refresh, () => {});
    },
    ticked: ticked.length,
    /** Whether a ticked line needs a Bot that takes it. */
    needsBot: {
      manage: ticked.some(({ line }) => line.kind === "skill"),
      assign: ticked.some(({ line }) => line.kind === "routine"),
    },
    keep: (botId: string | null) =>
      keep.mutate({
        items: ticked,
        botId,
        before: lost.current ? lost.current.at : (state.data?.last?.at ?? null),
      }),
    keeping: keep.isPending,
    done,
    undo: () => undo.mutate(),
    undoing: undo.isPending,
    /** Sends the text, or what was not placed of it, to a Bot, which puts its lines on this page. */
    sortBy: (botId: string) => sortBy.mutate({ botId, given: review?.rest || text }),
    sorting: sortBy.isPending,
  };
}
