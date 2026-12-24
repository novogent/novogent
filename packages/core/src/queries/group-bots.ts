import type { Bot } from "@novogent/api/schemas/bots";
import {
  GROUP_MAX_MEMBERS,
  GROUP_MIN_MEMBERS,
  GROUP_NAME_MAX,
  GROUP_NEWCOMER_READS,
  type GroupSettings,
} from "@novogent/api/schemas/groups";
import type { Audience } from "@novogent/api/schemas/shared";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { GroupsState } from "../groups/use-groups.ts";
import type { RosterState } from "../react/use-roster.ts";
import type { MachineText } from "../roster-words.ts";
import { useApi } from "./api.ts";
import { useJoinNames, type MemberView } from "./group-members.ts";
import { toggled, type Readers } from "./group-people.ts";
import { useRefreshTopics } from "./topics.ts";

/** One Bot of a list to pick from: whether it is picked, and why it cannot be when it is locked. */
export interface BotChoice {
  bot: Bot;
  machine: MachineText | undefined;
  on: boolean;
  locked: boolean;
  reason: string | null;
}

/** Where a new conversation leads once it is made. */
export type MadeConversation =
  | { kind: "topic"; botId: string; topic: string }
  | { kind: "group"; groupId: string };

/**
 * Making a conversation of several: 2 to 6 Bots, or one with another person. One Bot with other
 * people is a topic they share, or one open to everyone who may share that Bot. `bots` and `invited`
 * are picked at first; `open` shows what was made.
 */
export function useNewGroup({
  roster,
  groups,
  machines,
  bots,
  invited,
  open,
}: {
  roster: RosterState;
  groups: GroupsState;
  machines: ReadonlyMap<string, MachineText>;
  bots: readonly string[];
  invited: readonly string[];
  open: (made: MadeConversation) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshTopics();
  const joinNames = useJoinNames();
  const remote = roster.rows.filter(({ bot }) => bot.machine && !bot.machine.primary);
  const multiple = remote.length > 0;
  // A new or reconnected Bot cannot inherit a check made without it.
  const online = remote
    .filter(({ bot, face }) => bot.machine?.state === "online" && face !== "offline")
    .map(({ id }) => id)
    .sort();
  const eligibility = useQuery({
    ...orpc.groups.eligibility.queryOptions({
      queryKey: [...orpc.groups.eligibility.queryKey(), online],
    }),
    enabled: multiple && roster.status === "ready",
    retry: 1,
    meta: { ownErrorState: true },
  });
  const [picked, setPicked] = useState<Bot[]>(() =>
    roster.rows.flatMap(({ id, bot }) => (bots.includes(id) ? [bot] : [])),
  );
  const [people, setPeople] = useState<ReadonlySet<string>>(() => new Set(invited));
  const [readers, setReaders] = useState<Readers>("people");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const allowed = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: picked.map(({ id }) => id).sort() } }),
    enabled: picked.length > 0,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const others = picked.length === 0 ? [] : allowed.data;
  // Somebody picked who may not share a Bot picked later is left out, as the list shows.
  const joining = (others ?? []).flatMap(({ id }) => (people.has(id) ? [id] : []));
  // Only a conversation with one Bot can be open to everyone who may share it.
  const everyone = picked.length === 1 && readers === "everyone";
  const pair = everyone || (picked.length === 1 && joining.length > 0);

  const current = new Map(roster.rows.map((row) => [row.id, row]));
  // Keep a vanished selection on screen until the person unchecks it.
  const list = [
    ...roster.rows.map(({ bot }) => bot),
    ...picked.filter((bot) => !current.has(bot.id)),
  ];
  const chosen = picked.map((bot) => current.get(bot.id)?.bot ?? bot);
  const memberNames = joinNames(chosen.map((bot) => machines.get(bot.id)?.botName ?? bot.name));
  const full = picked.length >= GROUP_MAX_MEMBERS;
  const missing = pair ? 0 : Math.max(0, GROUP_MIN_MEMBERS - picked.length);
  const checkFailed = multiple && (eligibility.isError || eligibility.isPaused);
  const unavailable = new Set(eligibility.data?.unavailable);
  const unsupported = new Set(eligibility.data?.unsupported);
  const problem = (bot: Bot) => {
    const row = current.get(bot.id);
    if (!row || roster.status !== "ready") return t("groups.memberUnavailable");
    const status = machines.get(bot.id)?.status;
    if (status) return status;
    if (multiple && unavailable.has(bot.id)) return t("groups.memberUnavailable");
    if (multiple && unsupported.has(bot.id)) return t("groups.memberUnsupported");
    if (bot.machine && !bot.machine.primary) {
      if (groups.status === "unavailable") return t("groups.unavailable");
      if (checkFailed || row.face === "offline" || groups.status === "unreachable")
        return t("groups.memberUnavailable");
      if (!eligibility.isSuccess || eligibility.isFetching || groups.status === "loading")
        return t("groups.checkingMember");
    }
    return null;
  };
  const blocked =
    missing > 0 ||
    chosen.some(problem) ||
    (picked.length > 0 && !allowed.isSuccess) ||
    allowed.isPlaceholderData ||
    (!pair && groups.status === "unavailable");

  const choices = list.map((bot): BotChoice => {
    const on = picked.some(({ id }) => id === bot.id);
    const reason = problem(bot);
    return {
      bot,
      machine: machines.get(bot.id),
      on,
      locked: !on && (full || !!reason),
      reason,
    };
  });
  const toggle = (bot: Bot) => {
    setFailure(null);
    setPicked((prior) =>
      prior.some(({ id }) => id === bot.id)
        ? prior.filter(({ id }) => id !== bot.id)
        : prior.length >= GROUP_MAX_MEMBERS || problem(bot)
          ? prior
          : [...prior, bot],
    );
  };

  const create = async () => {
    if (blocked || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const [only] = chosen;
      if (pair && only) {
        const title = name.trim();
        const topic = await client.topics.create({
          botId: only.id,
          ...(everyone ? { everyone: true } : { people: joining }),
          ...(title ? { title } : {}),
        });
        void refresh(only.id);
        open({ kind: "topic", botId: only.id, topic: topic.id });
        return;
      }
      const made = await client.groups.create({
        people: joining,
        name: name.trim() || memberNames.slice(0, GROUP_NAME_MAX),
        botIds: chosen.map((bot) => bot.id),
      });
      void queryClient.invalidateQueries();
      open({ kind: "group", groupId: made.id });
    } catch (error) {
      setBusy(false);
      if (multiple) void eligibility.refetch();
      void allowed.refetch();
      const code = error instanceof ORPCError ? error.code : null;
      setFailure(
        t(
          code === "PRECONDITION_FAILED"
            ? "groups.cannotSeat"
            : code === "SERVICE_UNAVAILABLE"
              ? "groups.unavailable"
              : code === "PERSON_NOT_ALLOWED"
                ? "groups.people.notAllowed"
                : "groups.createFailed",
        ),
      );
    }
  };

  return {
    choices,
    chosen,
    toggle,
    full,
    count: picked.length,
    /** The people who may be brought in with the picked Bots, and those picked. */
    people: {
      people: others,
      failed: allowed.isError,
      onRetry: () => void allowed.refetch(),
      picked: people,
      onToggle: (id: string) => {
        setFailure(null);
        setPeople((prior) => toggled(prior, id));
      },
      disabled: busy,
    },
    readers,
    setReaders,
    name,
    setName,
    /** The picked Bots' names joined, which name a conversation the person does not name. */
    memberNames,
    busy,
    blocked,
    failure,
    checkFailed,
    checkAgain: () => void eligibility.refetch(),
    /** This server cannot run groups; one Bot with other people still works. */
    unavailable: groups.status === "unavailable" && !pair,
    /** What the button that makes it says. */
    action: busy
      ? t("groups.creating")
      : missing > 0
        ? picked.length === 1 && others?.length
          ? t("groups.pickBotOrPerson")
          : t("groups.pickMore", { count: missing })
        : t(pair ? "groups.createShared" : "groups.create"),
    create,
  };
}

const PROBLEMS = [
  "GROUP_BUSY",
  "GROUP_CHANGED",
  "GROUP_LEAD",
  "GROUP_ELSEWHERE",
  "GROUP_FILES",
  "PERSON_NOT_ALLOWED",
] as const;

/** Why Novogent refused the change, when it said so. */
const problemOf = (error: unknown) =>
  error instanceof ORPCError ? PROBLEMS.find((code) => code === error.code) : undefined;

/**
 * Changes a group's Bots, picked as in a new group; one that cannot join or leave says why. A saved
 * change runs `onSaved` and offers its undo as a notice.
 */
export function useGroupBots({
  members,
  audience,
  settings,
  roster,
  machines,
  me,
  onBots,
  onSaved,
}: {
  members: readonly MemberView[];
  audience: Audience | null;
  settings: GroupSettings | null;
  roster: RosterState;
  machines: ReadonlyMap<string, MachineText>;
  me: string | undefined;
  onBots: (botIds: string[]) => Promise<void>;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const held = members.map((member) => member.id);
  const [picked, setPicked] = useState<readonly string[]>(held);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const readers = (audience?.people ?? []).flatMap(({ id }) => (id === me ? [] : [id]));
  const joining = picked.filter((id) => !held.includes(id));
  const checks = joining.length > 0 && readers.length > 0;
  const allowed = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: [...joining].sort() } }),
    enabled: checks,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const shut =
    checks &&
    allowed.isSuccess &&
    !allowed.isPlaceholderData &&
    readers.some((id) => !allowed.data.some((person) => person.id === id));

  const rows = new Map<string, Bot>(roster.rows.map(({ id, bot }) => [id, bot]));
  for (const { id, bot } of members) if (bot && !rows.has(id)) rows.set(id, bot);
  const list = [...rows.values()].sort(
    (a, b) => Number(held.includes(b.id)) - Number(held.includes(a.id)),
  );
  const full = picked.length >= GROUP_MAX_MEMBERS;
  const few = Math.max(0, GROUP_MIN_MEMBERS - picked.length);
  const changed = joining.length > 0 || held.some((id) => !picked.includes(id));

  const reasonOf = (bot: Bot): string | null => {
    if (held.includes(bot.id)) {
      if (members.some((member) => member.id === bot.id && member.elsewhere))
        return t("groups.sheet.lockedElsewhere");
      if (settings?.answers === "lead" && settings.lead === bot.id)
        return t("groups.sheet.lockedLead");
      return null;
    }
    if (bot.machine && !bot.machine.primary) return t("groups.sheet.cannotJoinElsewhere");
    return null;
  };
  const choices = list.map((bot): BotChoice => {
    const on = picked.includes(bot.id);
    const reason = reasonOf(bot);
    return {
      bot,
      machine: machines.get(bot.id),
      on,
      locked: !!reason || (!on && full),
      reason,
    };
  });

  const say = (error: unknown) => {
    const problem = problemOf(error);
    return problem
      ? t(`groups.sheet.problem.${problem}`, { count: GROUP_NEWCOMER_READS })
      : t("groups.sheet.botsFailed");
  };
  const save = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await onBots([...picked]);
      tell({
        text: t("groups.sheet.botsChanged"),
        action: {
          label: t("groups.sheet.undo"),
          onPress: () =>
            void onBots(held).catch((error: unknown) => tell({ tone: "error", text: say(error) })),
        },
      });
      onSaved();
    } catch (error) {
      setFailure(say(error));
      setBusy(false);
    }
  };

  return {
    choices,
    toggle: (bot: Bot) => {
      setFailure(null);
      setPicked((prior) =>
        prior.includes(bot.id) ? prior.filter((id) => id !== bot.id) : [...prior, bot.id],
      );
    },
    count: picked.length,
    full,
    busy,
    failure,
    /** Somebody who reads the group may not share a Bot that would join. */
    shut,
    /** Who may share the joining Bots could not be read. */
    checkFailed: allowed.isError && checks,
    checkAgain: () => void allowed.refetch(),
    ready:
      changed &&
      few === 0 &&
      !shut &&
      !(checks && (!allowed.isSuccess || allowed.isPlaceholderData)),
    /** What the button that saves it says. */
    action: few > 0 ? t("groups.pickMore", { count: few }) : t("groups.sheet.saveBots"),
    save,
  };
}
