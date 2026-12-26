import type { HookRule, RoutineCall } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { eitherOf } from "../index.ts";
import { useApi } from "./api.ts";

/** A call shows up on an open page this soon. */
const CALLS_POLL_MS = 15_000;
/** The calls a page shows before the person asks for the rest. */
const FIRST_CALLS = 5;

/** A condition on a call, and what became of a call, as sentences. */
export function useCallWords() {
  const { t, i18n } = useTranslation();
  const rule = ({ field, test, values }: HookRule): string => {
    const words = eitherOf(
      values.map((value) => t("routines.calls.quoted", { words: value })),
      i18n.language,
    );
    if (field === undefined)
      return t(test === "not" ? "routines.calls.rule.nowhere" : "routines.calls.rule.anywhere", {
        words,
      });
    return t(`routines.calls.rule.${test}`, { field, words });
  };
  return {
    rule,
    result: ({ outcome, trial }: RoutineCall): string =>
      trial
        ? t("routines.calls.test", { result: t(`routines.calls.outcome.${outcome}`) })
        : t(`routines.calls.outcome.${outcome}`),
    /** What came, as its service names it or in words; null for one that says it already. */
    event: (call: RoutineCall): string | null => {
      if (call.start) return t(`routines.calls.start.${call.start}`);
      if (call.event !== null) return call.event;
      return call.outcome === "refused" || call.outcome === "limited"
        ? null
        : t("routines.calls.noEvent");
    },
    /** Why it started nothing; null for one that started or joined a run. */
    why: (call: RoutineCall): string | null => {
      if (call.outcome === "started" || call.outcome === "joined") return null;
      if (call.rule) return t("routines.calls.why.missed", { rule: rule(call.rule) });
      if (call.reason) return t(`routines.calls.why.${call.reason}`);
      return t(
        call.outcome === "limited"
          ? call.start
            ? "routines.calls.why.waits"
            : "routines.calls.why.limited"
          : call.outcome === "repeated"
            ? "routines.calls.why.repeated"
            : "routines.calls.why.undelivered",
      );
    },
  };
}

/** What came in for a routine that something starts, the newest first, and what became of each. */
export function useRoutineCalls({
  botId,
  routineId,
  enabled = true,
}: {
  botId: string;
  routineId: string;
  enabled?: boolean;
}) {
  const { orpc } = useApi();
  const [all, setAll] = useState(false);
  const list = useQuery({
    ...orpc.routines.calls.queryOptions({ input: { botId, routineId } }),
    enabled,
    refetchInterval: CALLS_POLL_MS,
    meta: { ownErrorState: true },
  });
  const calls = list.data?.calls ?? [];
  return {
    /** Undefined until they were read. */
    calls: list.data ? (all ? calls : calls.slice(0, FIRST_CALLS)) : undefined,
    failed: list.isError && !list.data,
    /** Whether the hour had its most runs at the newest call, which a narrower condition would end. */
    full: calls[0]?.outcome === "limited",
    /** What came for a start at an app waits for room, a webhook's call does not. */
    waits: calls[0]?.start !== undefined,
    more: calls.length > FIRST_CALLS,
    all,
    setAll,
    reread: () => void list.refetch(),
  };
}
