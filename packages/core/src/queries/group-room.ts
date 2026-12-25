import type { AppRouterClient } from "@novogent/api/routers/index";
import type { Ask } from "@novogent/api/schemas/chat";
import {
  GROUP_MAX_FILE_BYTES,
  GROUP_MAX_FILES,
  GROUP_MAX_FILES_BYTES,
} from "@novogent/api/schemas/group-limits";
import type { GroupAnswers, GroupHold, GroupSettings } from "@novogent/api/schemas/groups";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { audienceChanged } from "../chat.ts";
import { fileSize } from "../chat/attachments.ts";
import type { DraftContent } from "../chat/drafts.ts";
import type { MarkSending } from "../chat/file-marks.ts";
import { withQuotes } from "../chat/quotes.ts";
import { checkGroupFiles } from "../groups/files.ts";
import { nextSpeakers, pausedRound, roomLine } from "../groups/lines.ts";
import { mentionWord, outgoingText } from "../groups/mentions.ts";
import { peopleNamed, unclearPerson } from "../groups/named.ts";
import { memberFace, membersLive, roomTimeline } from "../groups/room.ts";
import { roomRows } from "../groups/rounds.ts";
import { memberTurns } from "../groups/turns.ts";
import { useGroupRoom, type GroupUpload } from "../groups/use-group-room.ts";
import type { GroupsState } from "../groups/use-groups.ts";
import type { MachineText } from "../roster-words.ts";
import { useApi } from "./api.ts";
import {
  useFormerMembers,
  useGroupMembers,
  useJoinNames,
  useRoomLineWords,
  type LabelledMember,
} from "./group-members.ts";
import { useLater } from "./later.ts";

/** The server's `TURN_MOVED`: the Bot's turn ended or began before the change reached it. */
const turnMoved = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "TURN_MOVED";

/**
 * One group chat as a screen draws it: its members named and coloured, the conversation in entries,
 * the header's live line, whom the message being written asks, and every action with its failure said
 * as a notice. `draft` is what stands unsent; `onSent` runs once a message is taken.
 */
export function useRoom({
  groupId,
  groups,
  machines,
  draft,
  onSent,
  onBack,
  uploads,
  me = null,
}: {
  groupId: string;
  /** The reader's own id, whom a message of theirs does not name. */
  me?: string | null;
  /** The client whose calls can carry this device's files, where the open workspace's cannot. */
  uploads?: AppRouterClient;
  groups: GroupsState;
  machines: ReadonlyMap<string, MachineText>;
  draft: DraftContent;
  onSent: () => void;
  /** Puts back a message for later that was not kept. */
  onBack?: (words: string, files: GroupUpload[]) => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const joinNames = useJoinNames();
  const listed = groups.groups.find((group) => group.id === groupId);
  const room = useGroupRoom({ client: uploads ?? client, groupId });
  const members = useGroupMembers(room.group?.members ?? listed?.members);
  // Keep the original names for mention matching and the room's stored handles.
  const labelled = useMemo(
    () =>
      members.map((member): LabelledMember => {
        const machine = machines.get(member.id);
        return { ...member, name: machine?.botName ?? member.name, machine };
      }),
    [members, machines],
  );
  const former = useFormerMembers(room.items, members);
  const speakers = useMemo(() => [...labelled, ...former], [labelled, former]);
  const entries = useMemo(() => roomTimeline(room, members), [room, members]);
  const people = room.group?.audience?.people;
  /** Whom a message can name beside the Bots. */
  const others = useMemo(
    () => (people ?? []).filter(({ id }) => id !== me).map(({ id, name }) => ({ id, name })),
    [people, me],
  );
  const turns = useMemo(
    () => memberTurns(room.items, room.status, members),
    [room.items, room.status, members],
  );
  const rows = useMemo(
    () =>
      roomRows(
        entries,
        room.items,
        members,
        (people ?? []).map((person) => person.name),
      ),
    [entries, room.items, members, people],
  );
  const live = useMemo(() => membersLive(room), [room]);
  const paused = useMemo(
    () => pausedRound(room.items, room.status?.maxContinues ?? 0),
    [room.items, room.status?.maxContinues],
  );
  const name = room.group?.name ?? listed?.name ?? "";

  const { text, quotes } = draft;
  const asked = useMemo(
    () => nextSpeakers(text, members, room.status?.settings ?? null, others),
    [text, members, room.status?.settings, others],
  );
  const named = useMemo(() => peopleNamed(text, others, members), [text, others, members]);
  /** The message names people and asks no Bot. */
  const onlyPeople = named.length > 0 && !asked.everyone && asked.ids.length === 0;
  const addressing = useMemo(() => (asked.everyone ? [] : asked.ids), [asked]);
  const nameOf = (id: string) => {
    const member = members.find((each) => each.id === id);
    return (
      machines.get(id)?.botName ??
      (member ? mentionWord(member, members) : t("groups.notes.someone"))
    );
  };

  const lineWords = useRoomLineWords(labelled);
  const line = lineWords(
    roomLine({
      status: room.status,
      live,
      stopping: room.stopping,
      addressing,
      memberCount: members.length,
    }),
  );
  const faces = useMemo(() => {
    const out: Record<string, BotFaceState> = {};
    for (const member of members) {
      const face = memberFace(room, member.id);
      // Whoever the person is addressing looks down to listen.
      out[member.id] = face === "idle" && addressing.includes(member.id) ? "listening" : face;
    }
    if (!room.connected && room.loaded) for (const id of Object.keys(out)) out[id] = "offline";
    return out;
  }, [members, room, addressing]);

  const [continuing, setContinuing] = useState(false);
  const { send, stop, continueRound, approve, retryTurn, loadOlder } = room;
  const { set: setLater } = useLater(room.group?.audience?.revision);
  const submit = useCallback(
    (
      words: string,
      files: GroupUpload[] = [],
      /** What is known of the marked files as the message goes, by the comment's id. */
      sending?: ReadonlyMap<string, MarkSending>,
      /** Keeps the message for this time instead (epoch ms). */
      at?: number,
    ) => {
      const whole = withQuotes(quotes, words, sending);
      const refuse = (text: string) => {
        tell({ tone: "error", text });
        return false;
      };
      if (unclearPerson(whole, others, members)) return refuse(t("groups.named.unclear"));
      const asks = nextSpeakers(whole, members, null, others);
      const forPeople =
        !asks.everyone && asks.ids.length === 0 && peopleNamed(whole, others, members).length > 0;
      if (files.length > 0 && forPeople) return refuse(t("groups.named.noFiles"));
      if (at !== undefined) {
        const text = whole ? outgoingText(whole, members, others) : "";
        if (text === null) {
          tell({ tone: "error", text: t("groups.whichBot") });
          return false;
        }
        onSent();
        void setLater(`group/${groupId}`, {
          text,
          files: files.map(({ file }) => file),
          sendAt: at,
        }).then((kept) => {
          if (!kept) onBack?.(words, files);
        });
        return true;
      }
      if (!send(whole, members, files, others)) {
        if (whole) tell({ tone: "error", text: t("groups.whichBot") });
        return false;
      }
      onSent();
      return true;
    },
    [send, setLater, groupId, members, others, quotes, onSent, onBack, t, tell],
  );
  const { hold, release, tellBot } = room;
  /** Holds one Bot back, or says why its turn could not be changed. */
  const onHold = useCallback(
    (botId: string, kind: GroupHold) => {
      hold(botId, kind).catch((error: unknown) =>
        tell({
          tone: "error",
          text: t(turnMoved(error) ? "groups.turns.moved" : "groups.turns.failed"),
        }),
      );
    },
    [hold, t, tell],
  );
  const onRelease = useCallback(
    (botId: string, kind: "skip" | "quiet") => {
      release(botId, kind).catch(() => tell({ tone: "error", text: t("groups.turns.failed") }));
    },
    [release, t, tell],
  );
  /** Says the draft into a Bot's running turn; false, with the reason said, when it did not go. */
  const tellTurn = useCallback(
    async (botId: string, words: string) => {
      const whole = withQuotes(quotes, words).trim();
      if (!whole) return false;
      try {
        await tellBot(botId, whole);
      } catch (error) {
        const why = turnMoved(error)
          ? "groups.turns.over"
          : audienceChanged(error)
            ? "groups.people.changed"
            : "groups.turns.notTold";
        tell({ tone: "error", text: t(why) });
        return false;
      }
      onSent();
      return true;
    },
    [tellBot, quotes, onSent, t, tell],
  );
  const onStop = useCallback(() => {
    stop().catch(() => tell({ tone: "error", text: t("groups.stopFailed") }));
  }, [stop, t, tell]);
  const onContinue = useCallback(
    (discussion: string) => {
      setContinuing(true);
      continueRound(discussion)
        .catch(() => tell({ tone: "error", text: t("groups.notes.continueFailed") }))
        .finally(() => setContinuing(false));
    },
    [continueRound, t, tell],
  );
  const onEarlier = useCallback(() => {
    void loadOlder().catch(() => tell({ tone: "error", text: t("groups.cantOpen.body") }));
  }, [loadOlder, t, tell]);

  const approvals = (room.status?.approvals ?? []).map((approval) => {
    const member = labelled.find((each) => each.id === approval.botId);
    const ask: Ask = {
      kind: "approval",
      id: approval.id,
      choices: ["once", "deny"],
      target: "command",
      ...(approval.command ? { command: approval.command } : {}),
      ...(approval.description ? { description: approval.description } : {}),
    };
    return {
      ask,
      botId: approval.botId,
      hue: member?.hue ?? members[0]?.hue ?? 265,
      botName: member?.name ?? t("groups.notes.someone"),
      answer: (choice: "once" | "deny") =>
        approve(approval.id, choice).catch((error: unknown) => {
          tell({ tone: "error", text: t("groups.notes.approveFailed") });
          throw error;
        }),
    };
  });
  const retries = (room.status?.retries ?? []).map((retry) => ({
    id: retry.id,
    text: retry.botId
      ? t("groups.notes.failed", { name: nameOf(retry.botId) })
      : t("groups.notes.blocked"),
    again: () => {
      retryTurn(retry.id).catch(() => tell({ tone: "error", text: t("groups.notes.retryFailed") }));
    },
  }));

  return {
    room,
    name,
    audience: room.group?.audience ?? null,
    settings: room.status?.settings ?? null,
    working: room.status?.working ?? false,
    /** Hermes could not start the group's turns. */
    stuck: Boolean(room.status?.problem),
    members,
    labelled,
    /** Everyone who speaks in the room, Bots no longer in the group included. */
    speakers,
    entries,
    /** The entries with each ended round put together. */
    rows,
    paused,
    line,
    /** Whom a message can name beside the Bots. */
    others,
    /** "Only Ayla is told. No Bot answers." while the draft names people and no Bot. */
    onlyTold: onlyPeople
      ? t("groups.named.only", {
          names: joinNames(named.map((each) => each.name)),
          count: named.length,
        })
      : undefined,
    /** The Bots at work in the round and those still to answer in it. */
    turns,
    holds: room.status?.holds ?? [],
    onHold,
    onRelease,
    tellTurn,
    /** Who has the floor now. */
    speaking: room.status?.activity.find((row) => row.state === "running")?.botId ?? null,
    faces,
    /** "Send to <names>" when the message asks some members; absent when it asks everyone. */
    sendTo:
      asked.everyone || !asked.ids.length
        ? undefined
        : t("groups.sendTo", { names: joinNames(asked.ids.map(nameOf)) }),
    submit,
    onStop,
    onContinue,
    continuing,
    onEarlier,
    approvals,
    retries,
    /** Deletes the group for everyone; `left` runs once it is gone. */
    remove: async (left: () => void) => {
      await room.remove();
      left();
      tell({ text: t("groups.sheet.deleted", { name }) });
      void queryClient.invalidateQueries();
    },
  };
}

/** What the group's own page changes: its name, who answers, its lead and what it is for. */
export function useGroupSetup({
  name,
  members,
  settings,
  onRename,
  onSetup,
}: {
  name: string;
  members: readonly { id: string }[];
  settings: GroupSettings | null;
  onRename: (name: string) => Promise<void>;
  onSetup: (input: {
    answers: GroupAnswers;
    lead: string | null;
    purpose: string;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [draftName, setDraftName] = useState(name);
  const [renaming, setRenaming] = useState(false);
  const [answers, setAnswers] = useState<GroupAnswers>(settings?.answers ?? "everyone");
  const [lead, setLead] = useState<string>(settings?.lead ?? members[0]?.id ?? "");
  const [purpose, setPurpose] = useState(settings?.purpose ?? "");
  const [saving, setSaving] = useState(false);
  const nameChanged = draftName.trim() !== name && draftName.trim().length > 0;
  const setupChanged =
    answers !== (settings?.answers ?? "everyone") ||
    (answers === "lead" && lead !== (settings?.lead ?? "")) ||
    purpose.trim() !== (settings?.purpose ?? "");

  const rename = async () => {
    if (!nameChanged || renaming) return;
    setRenaming(true);
    try {
      await onRename(draftName.trim());
    } catch {
      tell({ tone: "error", text: t("groups.sheet.renameFailed") });
    } finally {
      setRenaming(false);
    }
  };
  const save = async () => {
    if (!setupChanged || saving) return;
    setSaving(true);
    try {
      await onSetup({ answers, lead: answers === "lead" ? lead : null, purpose: purpose.trim() });
      tell({ text: t("groups.sheet.saved") });
    } catch {
      tell({ tone: "error", text: t("groups.sheet.saveFailed") });
    } finally {
      setSaving(false);
    }
  };
  return {
    draftName,
    setDraftName,
    nameChanged,
    renaming,
    rename,
    answers,
    setAnswers,
    lead,
    setLead,
    purpose,
    setPurpose,
    setupChanged,
    saving,
    save,
  };
}

/**
 * Which of the picked files a group's message can carry beside those it `holds`, with a notice for
 * each it cannot. A group with a Bot on another computer (`elsewhere`) carries none.
 */
export function useGroupFileCheck(elsewhere: boolean) {
  const { t, i18n } = useTranslation();
  const { tell } = useApi();
  const language = i18n.language;
  return useCallback(
    <T extends { name: string; size: number }>(files: T[], holds: readonly { size: number }[]) => {
      if (files.length === 0) return [];
      if (elsewhere) {
        tell({ tone: "error", text: t("groups.files.elsewhere") });
        return [];
      }
      const { accepted, refused } = checkGroupFiles(files, holds);
      for (const { file, problem } of refused)
        tell({
          tone: "error",
          text: t(`groups.files.${problem}`, {
            name: file.name,
            count: GROUP_MAX_FILES,
            size: fileSize(
              problem === "tooMuch" ? GROUP_MAX_FILES_BYTES : GROUP_MAX_FILE_BYTES,
              language,
            ),
          }),
        });
      return accepted;
    },
    [elsewhere, language, t, tell],
  );
}
