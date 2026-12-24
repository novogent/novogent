import type { AppRouterClient } from "@novogent/api/routers/index";
import type {
  MemoryChange,
  MemoryServiceStatus,
  MemoryTally,
  TeamLearningChoice,
} from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import { dateFormat, startOfToday } from "../reader-clock.ts";
import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";
import { useChangeWords } from "./memory-learned.ts";
import { useKeeperDraft, useMemoryHost } from "./memory-setup.ts";

// The company's memory service as Settings keeps it (ADR-026). The memories themselves are read in
// the memory pages.

const quietly = { meta: { ownErrorState: true } } as const;

/** How much a message recalls, as three plain choices inside the server's token range. */
const RECALL = { less: 600, standard: 1200, more: 2400 } as const;
type Recall = keyof typeof RECALL;
const recallOf = (tokens: number): Recall =>
  tokens <= 900 ? "less" : tokens <= 1800 ? "standard" : "more";

const TEAM_LEARNING: readonly TeamLearningChoice[] = ["off", "nearest", "every"];

/** How a page tells of a change of memory. */
interface MemoryTurning {
  /** Names the Bots a change did not reach. */
  keptNote: (failed: string[]) => void;
  /** Says that memory is on, and from when conversations use it. */
  turnedOn: () => void;
}

/** What an owner sets of a memory that is on, and turning it off. */
export function useMemorySettings(data: MemoryServiceStatus, keptNote: MemoryTurning["keptNote"]) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [turningOff, setTurningOff] = useState(false);
  const [recall, setRecall] = useState<Recall | null>(null);
  const [teamLearning, setTeamLearning] = useState<TeamLearningChoice | null>(null);
  const failed = (text: string) => tell({ tone: "error", text });

  const changeRecall = async (next: Recall) => {
    setRecall(next);
    try {
      await client.memory.setRecall({ recallTokens: RECALL[next] });
      await queryClient.invalidateQueries({ queryKey: orpc.memory.service.key() });
    } catch {
      failed(t("memory.setup.recallFailed"));
    }
    setRecall(null);
  };

  const changeTeamLearning = async (next: TeamLearningChoice) => {
    setTeamLearning(next);
    try {
      const saved = await client.memory.setTeamLearning({ teamLearning: next });
      queryClient.setQueryData(orpc.memory.service.queryKey(), (old) =>
        old ? { ...old, teamLearning: saved.teamLearning } : old,
      );
    } catch {
      failed(t("memory.setup.teamLearningFailed"));
    }
    setTeamLearning(null);
  };

  const turnOff = async () => {
    setTurningOff(true);
    try {
      const left = await client.memory.disconnect();
      tell({ text: t("memory.setup.turnedOff") });
      keptNote(left.failed);
      await queryClient.invalidateQueries({ queryKey: orpc.memory.key() });
    } catch {
      failed(t("memory.setup.turnOffFailed"));
    }
    setTurningOff(false);
  };

  return {
    since: data.silentSince
      ? t("memory.setup.silent", {
          date: dateFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(
            data.silentSince,
          ),
        })
      : data.connectedAt
        ? t("memory.setup.since", {
            date: dateFormat(i18n.language, { dateStyle: "medium" }).format(data.connectedAt),
          })
        : undefined,
    recall: {
      value: recall ?? recallOf(data.recallTokens),
      options: (Object.keys(RECALL) as Recall[]).map((value) => ({
        value,
        label: t(`memory.setup.recallChoice.${value}`),
      })),
      set: (next: Recall) => void changeRecall(next),
    },
    teamLearning: {
      value: teamLearning ?? data.teamLearning,
      options: TEAM_LEARNING.map((value) => ({
        value,
        label: t(`memory.setup.teamLearningChoice.${value}`),
        hint: t(`memory.setup.teamLearningHint.${value}`),
      })),
      set: (next: TeamLearningChoice) => void changeTeamLearning(next),
    },
    turningOff,
    turnOff: () => void turnOff(),
  };
}

/** Whether Honcho runs on the server's computer, and whether the owner's own one opens first. */
export function useMemoryHostState(saved: MemoryServiceStatus) {
  const host = useMemoryHost();
  return {
    /** Novogent did not set Honcho up here, so it needs the model's address and key. */
    outside: host.data ? !host.data.installed : false,
    ownFirst:
      host.data?.blocked === "notInstalled" ||
      host.data?.blocked === "unsupported" ||
      (saved.url !== null && host.data?.installed === false),
  };
}

type MemorySummary = Awaited<ReturnType<AppRouterClient["memory"]["summary"]>>;

/**
 * What memory holds for the company, its teams, its people and its Bots, and how it changed today.
 * A figure the server could not take (the Bots' while Hermes cannot list them) is left out.
 */
export function useMemoryHoldings() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const since = startOfToday(Date.now());
  const summary: UseQueryResult<MemorySummary> = useQuery({
    ...orpc.memory.summary.queryOptions({ input: { since } }),
    ...quietly,
  });
  const unreachable =
    summary.error instanceof ORPCError && summary.error.code === "SERVICE_UNAVAILABLE";
  return {
    summary,
    failed: unreachable ? t("memory.learned.unreachable") : t("memory.learned.loadFailed"),
    tally: (members: "teamCount" | "personCount" | "botCount", of: MemoryTally | null) =>
      of
        ? `${t(`memory.setup.holds.${members}`, { count: of.members })} · ${t("memory.setup.holds.notes", { count: of.notes })}`
        : undefined,
    today: (count: number) =>
      count > 0 ? t("memory.setup.changes.today", { count }) : t("memory.setup.changes.none"),
  };
}

/** Who did what to which note, for the latest change's one line. */
export function useLatestChangeText(botName: NameOfBot) {
  const { t } = useTranslation();
  const words = useChangeWords(botName);
  return (change: MemoryChange) => {
    const { who, what } = words(change);
    return t(`memory.setup.changes.latest.${what}`, {
      who,
      text: change.after ?? change.before ?? "",
    });
  };
}

type Problem = "keyRefused" | "notReachable" | "ownAddress" | "conflict" | "failed";

const PROBLEMS = {
  MEMORY_KEY_REFUSED: "keyRefused",
  MEMORY_SPACE_CONFLICT: "conflict",
  MEMORY_NOT_REACHABLE: "notReachable",
  MEMORY_OWN_ADDRESS: "ownAddress",
} as const satisfies Record<string, Problem>;

const isProblem = (code: string): code is keyof typeof PROBLEMS => Object.hasOwn(PROBLEMS, code);

/**
 * Turning memory on with a Honcho the company runs itself: its address and the company and private
 * workspaces with a scoped key each. A saved key goes only to the workspace it was given for.
 */
export function useMemoryTurnOn(saved: MemoryServiceStatus, { keptNote, turnedOn }: MemoryTurning) {
  const keeper = useKeeperDraft();
  const { t } = useTranslation();
  const { client } = useApi();
  const queryClient = useQueryClient();
  const [fields, setFields] = useState({
    url: saved.url ?? "",
    companyWorkspace: saved.spaces?.company?.workspace ?? "",
    companyKey: "",
    privateWorkspace: saved.spaces?.private?.workspace ?? "",
    privateKey: "",
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const url = fields.url.trim();
  const own = { workspace: fields.companyWorkspace.trim(), key: fields.companyKey.trim() };
  const personal = { workspace: fields.privateWorkspace.trim(), key: fields.privateKey.trim() };
  const sameUrl = saved.url !== null && url.replace(/\/+$/, "") === saved.url;
  const kept = (space: "company" | "private", workspace: string) =>
    sameUrl &&
    saved.spaces?.[space]?.workspace === workspace &&
    saved.spaces?.[space]?.keySaved === true;
  const companyKept = kept("company", own.workspace);
  const privateKept = kept("private", personal.workspace);
  const ready =
    url !== "" &&
    own.workspace !== "" &&
    personal.workspace !== "" &&
    own.workspace !== personal.workspace &&
    (own.key !== "" || companyKept) &&
    (personal.key !== "" || privateKept) &&
    !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      const { failed } = await client.memory.connect({
        url,
        company: { workspace: own.workspace, ...(own.key ? { key: own.key } : {}) },
        private: { workspace: personal.workspace, ...(personal.key ? { key: personal.key } : {}) },
        keeper: keeper(),
      });
      setFields((now) => ({ ...now, companyKey: "", privateKey: "" }));
      turnedOn();
      keptNote(failed);
      await queryClient.invalidateQueries();
    } catch (error) {
      setProblem(
        error instanceof ORPCError && isProblem(error.code) ? PROBLEMS[error.code] : "failed",
      );
    }
    setBusy(false);
  };

  const keyHint = (isKept: boolean) =>
    isKept ? t("memory.setup.keyKept") : t("memory.setup.keyHint");
  const keyProblem = problem === "keyRefused" ? t("memory.setup.keyRefused") : null;
  return {
    fields,
    set: (field: keyof typeof fields, value: string) => {
      setFields((now) => ({ ...now, [field]: value }));
      setProblem(null);
    },
    addressProblem:
      problem === "notReachable"
        ? t("memory.setup.notReachable")
        : problem === "ownAddress"
          ? t("memory.setup.ownAddress")
          : null,
    workspaceProblem: problem === "conflict" ? t("memory.setup.conflict") : null,
    keyProblem,
    companyKeyHint: keyHint(companyKept),
    privateKeyHint: keyHint(privateKept),
    failure: problem === "failed" ? t("memory.setup.failed") : null,
    ready,
    busy,
    submit: () => void submit(),
  };
}
