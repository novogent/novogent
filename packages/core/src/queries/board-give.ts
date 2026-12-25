import {
  ATTACHMENTS_FOLDER,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_MAX_BYTES,
} from "@novogent/api/schemas/files";
import type { CardHandling } from "@novogent/api/schemas/board";
import type { When as Schedule } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  CARD_BODY_MAX,
  type CardSource,
  createInput,
  dayKey,
  describeWhen,
  draftClock,
  draftProblem,
  draftWhen,
  draftZone,
  EVERY_DAY,
  joinSource,
  mainRosterRow,
  nameFromInstruction,
  normalizeDays,
  type OtherClock,
  ownDraft,
  type RosterRow,
  type RosterState,
  rosterWords,
  type RoutineDraft,
  teamOf,
  uploadFile,
  weekdayOf,
  WEEKDAYS,
  withFiles,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useCompanyZone } from "./clock.ts";
import { useFailureText, useRoutineWords } from "./routines.ts";

/** Now puts a card on the board; a chosen time or a repeat sets up a routine of the Bot. */
export type GiveWhen = "now" | "once" | "repeat";
export type GiveOften = "daily" | "weekdays" | "weekly";

/** Where what was given landed: a task on the board, or a routine of the Bot that took it. */
export type Given =
  | { kind: "card"; botId: string | null; cardId: string; title: string }
  | { kind: "routine"; botId: string; routineId: string; when: Schedule; clock: OtherClock };

/** A file given with the task; `landed` is its path in the working folder once it is uploaded. */
export interface GivenFile {
  key: string;
  file: File;
  landed?: string;
}

/** What the form opens filled in with, when the task was taken from a chat. */
export interface GiveStart {
  text: string;
  /** Files that go along, read as the form opens. */
  files: readonly { key: string; name: string; read: () => Promise<File> }[];
  /** The chat it was taken from, which the card leads back to. */
  source: CardSource;
}
const NO_FILES: GiveStart["files"] = [];

/** A task's title is its first line, cut to the board's limit; the rest is its body. */
function cardInput(text: string): { title: string; body: string } {
  const [first = "", ...rest] = text.trim().split("\n");
  const line = first.trim();
  // A first line past the limit keeps every word in the body, so nothing written is lost.
  if (line.length > 200) return { title: line.slice(0, 200).trimEnd(), body: text.trim() };
  return { title: line, body: rest.join("\n").trim() };
}

/** The days a repeat runs on; once a week is today's weekday on its clock. */
const daysFor = (often: GiveOften, zone: string) =>
  often === "daily"
    ? [...EVERY_DAY]
    : often === "weekdays"
      ? [...WEEKDAYS]
      : normalizeDays([weekdayOf(dayKey(Date.now(), zone))]);

/**
 * Giving a task: the words, the files, who does it and when. The main Bot comes first and is
 * picked. Now puts a task on the board; a chosen time sets up a routine that runs once then, and a
 * repeat one that runs every day, on weekdays or on today's weekday. Files upload into the working
 * folder's attachments on send, and an upload under way is let go when the form closes. `asked` is
 * the Bot the form opened for; `sender` sends the files where a client has its own way; `start` is
 * what was taken from a chat.
 */
export function useGiveTask({
  asked,
  roster,
  machines,
  sender,
  start,
}: {
  asked: string | null;
  roster: Pick<RosterState, "rows" | "primaryId">;
  machines: ReadonlyMap<string, { botName: string }>;
  sender?: ReturnType<typeof useApi>["client"];
  start?: GiveStart | undefined;
}) {
  const { t, i18n } = useTranslation();
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const routineWords = useRoutineWords();
  const language = i18n.language;
  const lines = useMemo(
    () => rosterWords((key, values) => t(key, values ?? {}), language),
    [t, language],
  );
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const [text, setText] = useState(start?.text ?? "");
  const [source, setSource] = useState<CardSource | null>(start?.source ?? null);
  // Files of the chat still being read; the task waits for them, so none stays behind unseen.
  const [bringing, setBringing] = useState(start?.files ?? NO_FILES);
  const [picked, setPicked] = useState<string | null>(asked);
  const [when, setWhen] = useState<GiveWhen>("now");
  const [handling, setHandling] = useState<CardHandling>("handle");
  const [often, setOften] = useState<GiveOften>("daily");
  // The day and time a routine starts from, set when a time or a repeat is first picked.
  const [draft, setDraft] = useState<RoutineDraft | null>(null);
  const [missing, setMissing] = useState(false);
  const [late, setLate] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [given, setGiven] = useState<Given | null>(null);
  const [attached, setAttached] = useState<GivenFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileKeys = useRef(0);
  // The uploads under way, let go when the form closes.
  const sending = useRef<AbortController | null>(null);
  useEffect(() => () => sending.current?.abort(), []);

  const attach = useCallback(
    (files: readonly File[]) => {
      const tooLarge = files.find((file) => file.size > UPLOAD_MAX_BYTES);
      if (tooLarge) setFailed(t("files.uploads.tooBig", { name: tooLarge.name }));
      const taken = files.filter((file) => file.size <= UPLOAD_MAX_BYTES);
      if (!taken.length) return;
      const added = taken.map((file) => {
        fileKeys.current += 1;
        return { key: `file-${fileKeys.current}`, file };
      });
      setAttached((list) => [...list, ...added]);
    },
    [t],
  );

  // Read once as the form opens. One taken off meanwhile is not attached when it comes.
  const wanted = useRef(new Set(bringing.map(({ key }) => key)));
  const brought = useRef(false);
  useEffect(() => {
    if (brought.current) return;
    brought.current = true;
    for (const { key, name, read } of bringing)
      void read()
        .then((file) => {
          if (wanted.current.has(key)) attach([file]);
        })
        .catch(() => {
          if (wanted.current.has(key)) setFailed(t("shell.give.bringFailed", { name }));
        })
        .finally(() => setBringing((list) => list.filter((each) => each.key !== key)));
  }, [bringing, attach, t]);

  // The lists refresh from the mutations' own options, which still run after the form is gone.
  const card = useMutation(
    orpc.board.create.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: orpc.board.key() }),
    }),
  );
  const routine = useMutation(
    orpc.routines.create.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
    }),
  );

  const rows = roster.rows.filter((row) => row.can.assign);
  const main = mainRosterRow(rows);
  const first =
    rows.find((row) => row.id === roster.primaryId) ?? main ?? (rows.length === 1 ? rows[0] : null);
  const members = chart.data?.members ?? [];
  const handsOn = (row: RosterRow) =>
    row === main || teamOf(members, row.id).members.some((each) => each.kind === "bot");
  const options = [...(main ? [main] : []), ...rows.filter((row) => row !== main)].map((row) => ({
    row,
    chooses: handsOn(row),
  }));
  const botId = picked ?? first?.id ?? null;
  const pickedRow = rows.find((row) => row.id === botId) ?? null;
  const needsTarget = !pickedRow && (picked !== null || rows.length > 0 || when !== "now");
  const choosing = pickedRow !== null && handsOn(pickedRow);
  const nameOf = (id: string | null): string =>
    id
      ? (machines.get(id)?.botName ??
        rows.find((row) => row.id === id)?.bot.name ??
        t("board.unknownBot"))
      : "";
  const busy = uploading || card.isPending || routine.isPending || bringing.length > 0;

  const company = useCompanyZone();
  // The routine the draft becomes for the time or repeat picked, with the words written so far.
  const scheduled: RoutineDraft | null =
    when === "now" || draft === null
      ? null
      : {
          ...draft,
          instruction: text.trim(),
          kind: when === "once" ? "once" : "time",
          days: daysFor(often, draftZone(draft)),
        };
  const schedule = scheduled ? draftWhen(scheduled) : null;
  const scheduledClock = scheduled ? draftClock(scheduled, Date.now()) : null;

  /**
   * Uploads the files given into the working folder's attachments, one after another, and resolves
   * to their paths; a file already uploaded by an earlier try is not sent again. Null when one
   * failed, with the failure shown, or when the form closed. After a success the form stays busy
   * until the caller hands the task on.
   */
  const upload = async (): Promise<string[] | null> => {
    if (!attached.some((item) => !item.landed))
      return attached.flatMap((item) => item.landed ?? []);
    const controller = new AbortController();
    sending.current = controller;
    setUploading(true);
    const paths: string[] = [];
    let current: GivenFile | undefined;
    try {
      for (const item of attached) {
        current = item;
        const landed =
          item.landed ??
          (
            await uploadFile({
              client: sender ?? client,
              file: item.file,
              parent: ATTACHMENTS_FOLDER,
              name: item.file.name,
              chunkBytes: UPLOAD_CHUNK_BYTES,
              signal: controller.signal,
            })
          ).path;
        setAttached((list) =>
          list.map((each) => (each.key === item.key ? { ...each, landed } : each)),
        );
        paths.push(landed);
      }
      return paths;
    } catch {
      if (controller.signal.aborted) return null;
      setUploading(false);
      setFailed(t("shell.give.attachFailed", { name: current?.file.name ?? "" }));
      return null;
    }
  };

  const submit = () => {
    if (busy || needsTarget) return;
    const words = text.trim();
    if (!words) {
      setMissing(true);
      return;
    }
    setFailed(null);
    if (scheduled && botId) {
      if (draftProblem(scheduled, { now: Date.now(), needsInstruction: true }) === "past") {
        setLate(true);
        return;
      }
      if (!schedule) return;
    }
    void upload().then((paths) => {
      if (paths === null) return;
      setUploading(false);
      if (scheduled && botId) {
        const input = createInput(
          { ...scheduled, instruction: withFiles(words, paths) },
          { botId, name: nameFromInstruction(words) || t("routines.newRoutine") },
        );
        if (!input) return;
        routine.mutate(input, {
          onSuccess: (made) =>
            setGiven({
              kind: "routine",
              botId,
              routineId: made.id,
              when: input.when,
              clock: scheduledClock,
            }),
          onError: (error) => setFailed(failureText(error, t("routines.addFailed"))),
        });
        return;
      }
      const { title, body: rest } = cardInput(words);
      const body = joinSource(withFiles(rest, paths), source);
      if (body.length > CARD_BODY_MAX) {
        setFailed(t("shell.give.tooLong", { count: body.length - CARD_BODY_MAX }));
        return;
      }
      const input = { title, body, botId, goalMode: false, handling };
      card.mutate(input, {
        onSuccess: (made) => setGiven({ kind: "card", botId, cardId: made.id, title }),
        onError: () => setFailed(t("board.newCard.failed")),
      });
    });
  };

  /** What the picked Bot is and whether it is free, or that it hands the task on. */
  const whoNote = (() => {
    if (!pickedRow) return null;
    if (choosing) return t("shell.give.choosesNote", { name: nameOf(pickedRow.id) });
    const { bot, face, subtitle } = pickedRow;
    const role = bot.description || (bot.isDefault ? t("bots.mainBot") : "");
    const state =
      face === "offline"
        ? t("roster.line.unreachable")
        : subtitle.kind === "ask"
          ? t(`roster.need.${subtitle.need.kind}`)
          : subtitle.kind === "activity" || subtitle.kind === "elsewhere"
            ? lines.subtitle(subtitle)
            : t("shell.give.free");
    return role ? t("shell.give.roleState", { role, state }) : state;
  })();
  const whenNote = (() => {
    const name = nameOf(botId);
    if (late) return t("routines.form.problem.past");
    if (schedule)
      return t("shell.give.routineNote", {
        schedule: describeWhen(schedule, routineWords.words, scheduledClock),
        name,
      });
    return choosing
      ? t("shell.give.boardNoteChooses", { name })
      : t("shell.give.boardNote", { name });
  })();

  return {
    text,
    setText,
    options,
    botId,
    pick: (id: string) => setPicked(id),
    /** The picked Bot is one the person can give tasks to. */
    whoNote,
    needsTarget,
    nameOf,
    when,
    pickWhen: (next: GiveWhen) => {
      if (next !== "now" && draft === null) setDraft(ownDraft(Date.now(), company));
      setLate(false);
      setWhen(next);
    },
    /** What the Bot does before it asks; it goes on a task's card, so only "now" has it. */
    handling,
    setHandling,
    often,
    setOften: (next: GiveOften) => {
      setLate(false);
      setOften(next);
    },
    draft,
    setDraftPart: (part: Partial<RoutineDraft>) => {
      setLate(false);
      setDraft((current) => (current ? { ...current, ...part } : current));
    },
    scheduled,
    whenNote,
    late,
    /** A send was tried without words. */
    wordless: missing && !text.trim(),
    attached,
    attach,
    detach: (key: string) => setAttached((list) => list.filter((each) => each.key !== key)),
    bringing,
    leaveOut: (key: string) => {
      wanted.current.delete(key);
      setBringing((list) => list.filter((each) => each.key !== key));
    },
    /** The chat a card leads back to; a routine keeps none. */
    source: when === "now" ? source : null,
    dropSource: () => setSource(null),
    busy,
    failed,
    submit,
    given,
    /** What became of a given task, in a line. */
    doneLine: (made: Given): string => {
      if (made.kind === "routine")
        return made.when.kind === "once"
          ? t("shell.give.tookOnce", { when: routineWords.moment(made.when.at) })
          : t("shell.give.tookRoutine", {
              schedule: describeWhen(made.when, routineWords.words, made.clock),
            });
      const took = rows.find((row) => row.id === made.botId);
      return took && handsOn(took)
        ? t("shell.give.tookChooses")
        : t("shell.give.tookCard", { title: made.title });
    },
    reset: () => {
      setText("");
      setPicked(null);
      setWhen("now");
      setHandling("handle");
      setOften("daily");
      setDraft(null);
      setMissing(false);
      setLate(false);
      setFailed(null);
      setGiven(null);
      setAttached([]);
      setSource(null);
    },
  };
}
