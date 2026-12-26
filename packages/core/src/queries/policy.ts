import {
  type Advice,
  type ApprovalMode,
  type OperatingPolicy,
  PLAN_RESERVES,
  POLICY_FIELDS,
  type PolicyApplied,
  type PolicyView,
} from "@novogent/api/schemas/company";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { centsFrom, dollarsText, normalized, policyChanged } from "../index.ts";
import { useApi } from "./api.ts";
import { useUnsaved } from "./unsaved.ts";
import { useRecentChanges, type useUndoLogged } from "./cards-changes.ts";
import { useNumbers } from "./settings-numbers.ts";

const MODES: readonly ApprovalMode[] = ["off", "smart", "manual"];
const ADVICE: readonly Advice[] = ["asked", "matters", "always"];

/** The longest words of a decision level. */
export const LEVEL_MAX = 300;
/** The longest words of one of the company's own topics. */
export const TOPIC_MAX = 200;

/** The page's history also shows where Bots work and what they never do, which save by themselves. */
export const POLICY_PAGE_CHANGES = ["policy", "autonomy", "workPlace", "neverRule"] as const;
const POLICY_ONLY = ["policy"] as const;

export type PolicyLevel = keyof OperatingPolicy["levels"];

/** A save made on the page: the version it wrote and the words that say how it reached the Bots. */
export interface PolicySaved {
  at: number | null;
  words: string;
}

/**
 * The operating policy with whether the person may change it. `saved` is the last save made here
 * while it is still the saved version; it lives above the form, which starts again from every one.
 */
export function usePolicy() {
  const { orpc } = useApi();
  const quiet = { meta: { ownErrorState: true } };
  const view = useQuery({ ...orpc.company.policy.queryOptions(), ...quiet });
  const access = useQuery({ ...orpc.access.status.queryOptions(), ...quiet });
  const [saved, setSaved] = useState<PolicySaved | null>(null);
  return {
    view,
    canEdit: access.data?.superadmin === true,
    saved: saved !== null && saved.at === view.data?.updatedAt ? saved.words : null,
    onSaved: setSaved,
  };
}

/** How many things the draft changes: each field, each decision level and each topic counts once. */
function changeCount(saved: OperatingPolicy, draft: OperatingPolicy): number {
  const before = normalized(saved);
  const after = normalized(draft);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const fields = POLICY_FIELDS.filter(
    (field) => field !== "levels" && field !== "closedList" && !same(before[field], after[field]),
  ).length;
  const levels = (["act", "record"] as const).filter(
    (level) => before.levels[level] !== after.levels[level],
  ).length;
  const ids = new Set([...before.closedList, ...after.closedList].map((item) => item.id));
  const topics = [...ids].filter(
    (id) =>
      !same(
        before.closedList.find((item) => item.id === id),
        after.closedList.find((item) => item.id === id),
      ),
  ).length;
  return fields + levels + topics;
}

/** The size a policy the server refused as too long came to; null for any other failure. */
function tooLongOf(error: unknown): { chars: number; max: number } | null {
  if (!(error instanceof ORPCError) || error.code !== "TOO_LONG") return null;
  const data: unknown = error.data;
  if (typeof data !== "object" || !data) return null;
  const chars: unknown = Reflect.get(data, "chars");
  const max: unknown = Reflect.get(data, "max");
  return typeof chars === "number" && typeof max === "number" ? { chars, max } : null;
}

/**
 * The policy as its owner edits it: the draft with the limit as typed, saving it whole over the
 * version it was read at, and undoing the last save. `time` says a moment as the roster does and
 * `onTooLong` runs when the server refuses the policy for its length.
 */
export function usePolicyForm({
  view,
  canEdit,
  saved,
  onSaved,
  undo,
  time,
  onTooLong,
}: {
  view: PolicyView;
  canEdit: boolean;
  /** How the save made on this page reached the Bots, while it is the saved version. */
  saved: string | null;
  onSaved: (saved: PolicySaved | null) => void;
  undo: ReturnType<typeof useUndoLogged>;
  time: (at: number, now: number) => string;
  onTooLong?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  // A change goes over the version it was made on, so it is kept for that version alone.
  const [typed, setTyped] = useUnsaved<{ policy: OperatingPolicy; spend: string }>(
    `policy/${view.updatedAt ?? "defaults"}`,
  );
  const { policy: draft, spend } = typed ?? {
    policy: view.policy,
    spend: dollarsText(view.policy.spendLimitCents),
  };
  const [tooLong, setTooLong] = useState<{ chars: number; max: number } | null>(null);
  const cents = centsFrom(spend);
  const next = cents === null ? draft : { ...draft, spendLimitCents: cents };
  const changed = policyChanged(view.policy, next);
  const count = changed ? changeCount(view.policy, next) : 0;

  const savedWords = (applied: PolicyApplied | null): string => {
    if (applied && (!applied.written || !applied.everyBot)) return t("company.policy.savedOffline");
    if (applied && applied.failed.length > 0)
      return t("company.policy.savedPartly", { bots: joinList(applied.failed, i18n.language) });
    return t("company.policy.saved");
  };
  const save = useMutation({
    mutationFn: () =>
      client.company.setPolicy({ policy: normalized(next), updatedAt: view.updatedAt }),
    onSuccess: (result) => {
      setTyped(null);
      onSaved({ at: result.view.updatedAt, words: savedWords(result.applied) });
      queryClient.setQueryData(orpc.company.policy.queryKey(), result.view);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "CONFLICT") {
        void queryClient.invalidateQueries({ queryKey: orpc.company.policy.queryKey() });
        tell({ tone: "error", text: t("company.policy.conflict") });
        return;
      }
      const size = tooLongOf(error);
      if (!size) return tell({ tone: "error", text: t("company.policy.saveFailed") });
      setTooLong(size);
      onTooLong?.();
    },
  });

  // The change log keeps every change; Undo puts back the policy's latest, the one saved here.
  const latest = useRecentChanges(POLICY_ONLY).data?.entries[0];
  const reached = latest?.subject === "policy" ? latest.reach : null;
  const everyBot = reached !== null && reached.reached >= reached.of;

  const when = view.updatedAt === null ? null : time(view.updatedAt, Date.now());
  const changedLine =
    when === null
      ? t("company.policy.neverChanged")
      : view.updatedBy
        ? t("company.policy.changedBy", { name: view.updatedBy, when })
        : t("company.policy.changedBySomeone", { when });

  return {
    draft,
    change: (policy: OperatingPolicy) => {
      setTooLong(null);
      setTyped({ policy, spend });
    },
    spend: {
      text: spend,
      invalid: cents === null,
      set: (text: string) => {
        setTooLong(null);
        setTyped({ policy: draft, spend: text });
      },
    },
    /** The limit per decision as it stands, in dollars. */
    amount: `$${dollarsText(cents ?? view.policy.spendLimitCents)}`,
    topicsOn: draft.closedList.filter((item) => item.on).length,
    tooLong,
    changed,
    ready: canEdit && changed && cents !== null && !save.isPending,
    save: () => save.mutate(),
    saving: save.isPending,
    discard: () => {
      setTooLong(null);
      setTyped(null);
    },
    undo: {
      possible: latest?.undoable === true,
      busy: undo.isPending,
      run: () => {
        if (latest?.undoable && !latest.undone)
          undo.mutate(latest.id, { onSuccess: () => onSaved(null) });
      },
    },
    changedLine,
    /** Where the page stands: how much is unsaved, how the save went, or who changed it last. */
    status: changed
      ? t("company.policy.unsaved", { count })
      : (saved ?? (canEdit ? changedLine : `${changedLine} ${t("settings.readOnly")}`)),
    /** How far the latest change reached the Bots; null when the latest was not the policy's. */
    reach:
      latest?.subject !== "policy"
        ? null
        : {
            everyBot,
            text:
              reached === null
                ? t("company.policy.reachNone")
                : everyBot
                  ? t("company.policy.reachAll", { of: reached.of })
                  : t("company.policy.reachSome", reached),
          },
  };
}

export type PolicyForm = ReturnType<typeof usePolicyForm>;

/** One of the policy's few-way choices: its words, its options and how it stands. */
export interface PolicyChoice {
  id: string;
  title: string;
  question: string;
  value: string;
  /** `name` says an option in full, for a screen reader. */
  options: { value: string; label: string; name: string }[];
  onChange: (value: string) => void;
  footer: string;
}

/** The advice Bots ask of each other, the approval mode and the share of a plan kept back. */
export function usePolicyChoices({
  draft,
  change,
}: Pick<PolicyForm, "draft" | "change">): Record<"advice" | "safety" | "reserve", PolicyChoice> {
  const { t } = useTranslation();
  const numbers = useNumbers();
  const reserved = (percent: number) =>
    percent === 0 ? t("company.policy.reserve.none") : numbers.percent(percent);
  return {
    advice: {
      id: "policy-advice",
      title: t("company.policy.advice.title"),
      question: t("company.policy.advice.question"),
      value: draft.advice,
      options: ADVICE.map((level) => ({
        value: level,
        label: t(`company.policy.advice.${level}`),
        name: t(`company.policy.advice.${level}Name`),
      })),
      onChange: (value) => {
        const advice = ADVICE.find((level) => level === value);
        if (advice) change({ ...draft, advice });
      },
      footer: t(`company.policy.advice.${draft.advice}Footer`),
    },
    safety: {
      id: "policy-safety",
      title: t("company.policy.safety.title"),
      question: t("company.policy.safety.approvals"),
      value: draft.approvalMode,
      options: MODES.map((mode) => ({
        value: mode,
        label: t(`company.policy.safety.${mode}`),
        name: t(`company.policy.safety.${mode}Name`),
      })),
      onChange: (value) => {
        const approvalMode = MODES.find((mode) => mode === value);
        if (approvalMode) change({ ...draft, approvalMode });
      },
      footer: t("company.policy.safety.approvalsFooter", { mode: draft.approvalMode }),
    },
    reserve: {
      id: "policy-reserve",
      title: t("company.policy.reserve.title"),
      question: t("company.policy.reserve.question"),
      value: String(draft.planReserve),
      options: PLAN_RESERVES.map((percent) => ({
        value: String(percent),
        label: reserved(percent),
        name: reserved(percent),
      })),
      onChange: (value) =>
        change({
          ...draft,
          planReserve: PLAN_RESERVES.find((percent) => String(percent) === value) ?? 0,
        }),
      footer: t(
        draft.planReserve === 0
          ? "company.policy.reserve.noneFooter"
          : "company.policy.reserve.footer",
        { percent: numbers.percent(draft.planReserve) },
      ),
    },
  };
}
