import {
  type FindHit,
  findHits,
  parseMarkdown,
  pickPassage,
  plainText,
  readSeek,
  startHit,
  stepHit,
  type TimelineEntry,
} from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** How long the chat must stay still before a weaker match is taken. */
const QUIET_MS = 1_200;
/** How long the message a search found stays marked. */
const MARKED_MS = 4_000;

const plain = (text: string): string => plainText(parseMarkdown(text));

/** The words a reader sees of a message, a reply or a routine's result; null for any other entry. */
function wordsOf(entry: TimelineEntry): string | null {
  switch (entry.kind) {
    case "user":
      return plain(entry.text);
    case "routine":
      return entry.text ? plain(entry.text) : null;
    case "turn":
      return entry.groups
        .flatMap((group) => (group.kind === "text" ? [plain(group.text)] : []))
        .join("\n");
    default:
      return null;
  }
}

/** Find in chat over the loaded messages: every match, and the one that is shown. */
export function useFind(entries: TimelineEntry[], reading: () => string | null) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState<FindHit | null>(null);
  const texts = useMemo(
    () =>
      open
        ? entries.flatMap((entry) => {
            const text = wordsOf(entry);
            return text ? [{ id: entry.id, text }] : [];
          })
        : [],
    [open, entries],
  );
  const hits = useMemo(() => (query.trim() ? findHits(texts, query) : []), [texts, query]);
  const at = hits.findIndex(
    (hit) => hit.entryId === current?.entryId && hit.index === current.index,
  );
  const search = (next: string) => {
    setQuery(next);
    const found = next.trim() ? findHits(texts, next) : [];
    const order = texts.map((each) => each.id);
    setCurrent(found[startHit(found, order, reading())] ?? null);
  };
  return {
    open,
    query,
    search,
    hit: open ? current : null,
    current: at,
    total: hits.length,
    step: (direction: "previous" | "next") =>
      setCurrent(hits[stepHit(hits.length, at, direction)] ?? null),
    begin: () => setOpen(true),
    end: () => {
      setOpen(false);
      setQuery("");
      setCurrent(null);
    },
  };
}

/**
 * The message a search over everything found (`?seek=` on the chat's address), once the history
 * holds it. A weaker match is taken only when the chat has stayed still for a moment.
 */
export function useSeek(seek: string | null, entries: TimelineEntry[], loaded: boolean) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [hit, setHit] = useState<FindHit | null>(null);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!seek || !loaded || done === seek) return;
    const target = readSeek(seek);
    const messages = entries.flatMap((entry) => {
      const text = wordsOf(entry);
      return text
        ? [
            {
              id: entry.id,
              text,
              from: entry.kind === "user" ? ("you" as const) : ("bot" as const),
            },
          ]
        : [];
    });
    const land = (settled: boolean) => {
      const found = target ? messages[pickPassage(messages, target, settled)] : undefined;
      if (!found && !settled) return false;
      setDone(seek);
      if (found) {
        setHit({ entryId: found.id, index: 0 });
        AccessibilityInfo.announceForAccessibility(t("palette.seek.found"));
      } else tell({ text: t("palette.seek.missing") });
      return true;
    };
    if (land(false)) return;
    const quiet = setTimeout(() => land(true), QUIET_MS);
    return () => clearTimeout(quiet);
  }, [seek, entries, loaded, done, t, tell]);
  useEffect(() => {
    if (!hit) return;
    const timer = setTimeout(() => setHit(null), MARKED_MS);
    return () => clearTimeout(timer);
  }, [hit]);
  return hit;
}
