import { fileCategory } from "@novogent/api/schemas/file-kinds";
import {
  ATTACHMENTS_FOLDER,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_MAX_BYTES,
} from "@novogent/api/schemas/files";
import type { When as Schedule } from "@novogent/api/schemas/routines";
import {
  createInput,
  dayKey,
  describeWhen,
  draftClock,
  draftProblem,
  draftWhen,
  draftZone,
  EVERY_DAY,
  fileSize,
  mainRosterRow,
  nameFromInstruction,
  normalizeDays,
  ownDraft,
  teamOf,
  uploadFile,
  weekdayOf,
  type OtherClock,
  WEEKDAYS,
  type RosterRow,
  type RoutineDraft,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants, IconButton, MainAction } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Paperclip, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { composerField } from "@/components/chat/composer-parts";
import { DateField } from "@/components/date-field";
import { FILE_ICONS } from "@/components/files/icons";
import { Keys } from "@/components/palette/keys";
import { applePlatform } from "@/components/palette/state";
import { useBotMachines } from "@/components/roster/machines";
import { useRosterWords } from "@/components/roster/words";
import { ClockChoice } from "@/components/routines/clock-choice";
import { useFailureText, useRoutineWords } from "@/components/routines/use-words";
import { useShell } from "@/components/shell/shell-context";
import { TimeField } from "@/components/time-field";
import { useCompanyZone } from "@novogent/core/queries";
import { client, orpc } from "@/utils/orpc";

/** Now puts a card on the board; a chosen time or a repeat sets up a routine of the Bot. */
type When = "now" | "once" | "repeat";
type Often = "daily" | "weekdays" | "weekly";

/** Where what was given landed: a task on the board, or a routine of the Bot that took it. */
type Given =
  | { kind: "card"; botId: string | null; cardId: string; title: string }
  | { kind: "routine"; botId: string; routineId: string; when: Schedule; clock: OtherClock };

/** A task's title is its first line, cut to the board's limit; the rest is its body. */
function cardInput(text: string): { title: string; body: string } {
  const [first = "", ...rest] = text.trim().split("\n");
  const line = first.trim();
  // A first line past the limit keeps every word in the body, so nothing written is lost.
  if (line.length > 200) return { title: line.slice(0, 200).trimEnd(), body: text.trim() };
  return { title: line, body: rest.join("\n").trim() };
}

/** A file given with the task; `landed` is its path in the working folder once it is uploaded. */
interface Attached {
  key: string;
  file: File;
  landed?: string;
}

/**
 * The words a Bot reads with one line for each file given, naming its path in the working folder
 * so the Bot finds it. Text sent to Bots stays English.
 */
const withFiles = (words: string, paths: readonly string[]) =>
  paths.length
    ? [words, paths.map((path) => `Attached file in the working folder: ${path}`).join("\n")]
        .filter(Boolean)
        .join("\n\n")
    : words;

/** The days a repeat runs on; once a week is today's weekday on its clock. */
const daysFor = (often: Often, zone: string) =>
  often === "daily"
    ? [...EVERY_DAY]
    : often === "weekdays"
      ? [...WEEKDAYS]
      : normalizeDays([weekdayOf(dayKey(Date.now(), zone))]);

/** A group's name above it, 4 px in from the edge of the field under it. */
const LABEL = "block ps-1 pb-2 text-subhead font-medium text-ink compact:text-body";
/** The line under a group that says what the choice will do. */
const NOTE = "mt-2 ps-1 text-caption text-pretty text-ink-2 compact:text-footnote";

/**
 * Give a task (the round button beside the phone's tabs): what should be done, in the person's own
 * words, who does it and when. Files picked or dropped on the sheet upload into the working
 * folder's attachments on send, and the task names each one's path for the Bot. The main Bot
 * comes first and is picked, to hand the task to the team or Bot that fits; a Bot that leads a
 * team of Bots hands it on within it. Now puts a task on the board for that Bot; a chosen time
 * sets up a routine that runs once then, and a repeat one that runs every day, on weekdays or on
 * today's weekday, at the time shown. Then the Bot that took it shows, with the way to what was
 * made and to giving another.
 */
export function GiveTaskSheet({
  open,
  onOpenChange,
  botId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Bot it opens for; the person may still pick another. */
  botId: string | null;
}) {
  const { t } = useTranslation();
  // The sheet mounts its content on each opening and drops it on closing, so the form starts empty
  // every time and a send still on its way is let go instead of answering the next opening.
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("shell.give.title")} width="wide">
      <GiveTask close={() => onOpenChange(false)} botId={botId} />
    </Sheet>
  );
}

function GiveTask({ close, botId: asked }: { close: () => void; botId: string | null }) {
  const { t, i18n } = useTranslation();
  const ids = {
    what: useId(),
    error: useId(),
    who: useId(),
    whoNote: useId(),
    day: useId(),
    time: useId(),
    often: useId(),
  };
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const routineWords = useRoutineWords();
  const rosterWords = useRosterWords();
  const { roster, wide } = useShell();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(asked);
  const [when, setWhen] = useState<When>("now");
  const [often, setOften] = useState<Often>("daily");
  // The day and time a routine starts from, set when a time or a repeat is first picked.
  const [draft, setDraft] = useState<RoutineDraft | null>(null);
  const [missing, setMissing] = useState(false);
  const [late, setLate] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [given, setGiven] = useState<Given | null>(null);
  const [attached, setAttached] = useState<Attached[]>([]);
  const [uploading, setUploading] = useState(false);
  // A file dragged from the computer is over the sheet.
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileKeys = useRef(0);
  // The uploads under way, let go when the sheet closes.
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

  // The lists refresh from the mutations' own options, which still run after the sheet lets go.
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

  const reset = () => {
    setText("");
    setPicked(null);
    setWhen("now");
    setOften("daily");
    setDraft(null);
    setMissing(false);
    setLate(false);
    setFailed(null);
    setGiven(null);
    setAttached([]);
  };

  const machines = useBotMachines();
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
  const nameOf = (id: string | null) =>
    id
      ? (machines.get(id)?.botName ??
        rows.find((row) => row.id === id)?.bot.name ??
        t("board.unknownBot"))
      : "";
  const busy = uploading || card.isPending || routine.isPending;

  // A file dropped anywhere on the sheet is given with the task, never opened by the browser.
  useEffect(() => {
    const sheet = formRef.current?.closest("dialog");
    if (!sheet) return;
    const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const over = (event: DragEvent) => {
      if (!carriesFiles(event) || !event.dataTransfer) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = busy ? "none" : "copy";
      setDragging(!busy);
    };
    const leave = (event: DragEvent) => {
      if (!sheet.contains(event.relatedTarget as Node | null)) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event) || !event.dataTransfer) return;
      event.preventDefault();
      setDragging(false);
      // A send under way takes the files it started with; one dropped meanwhile would be lost.
      if (!busy) attach([...event.dataTransfer.files]);
    };
    sheet.addEventListener("dragover", over);
    sheet.addEventListener("dragleave", leave);
    sheet.addEventListener("drop", drop);
    return () => {
      sheet.removeEventListener("dragover", over);
      sheet.removeEventListener("dragleave", leave);
      sheet.removeEventListener("drop", drop);
    };
  }, [attach, busy, given]);

  const company = useCompanyZone();
  const pickWhen = (next: When) => {
    if (next !== "now" && draft === null) setDraft(ownDraft(Date.now(), company));
    setLate(false);
    setWhen(next);
  };
  const setDraftPart = (part: Partial<RoutineDraft>) => {
    setLate(false);
    setDraft((current) => (current ? { ...current, ...part } : current));
  };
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
   * failed, with the failure shown, or when the sheet closed. After a success the sheet stays busy
   * until the caller hands the task on.
   */
  const upload = async (): Promise<string[] | null> => {
    if (!attached.some((item) => !item.landed))
      return attached.flatMap((item) => item.landed ?? []);
    const controller = new AbortController();
    sending.current = controller;
    setUploading(true);
    const paths: string[] = [];
    let current: Attached | undefined;
    try {
      for (const item of attached) {
        current = item;
        const landed =
          item.landed ??
          (
            await uploadFile({
              client,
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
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
      const { title, body } = cardInput(words);
      const input = { title, body: withFiles(body, paths), botId, goalMode: false };
      card.mutate(input, {
        onSuccess: (made) => setGiven({ kind: "card", botId, cardId: made.id, title }),
        onError: () => setFailed(t("board.newCard.failed")),
      });
    });
  };
  // Mod+Enter gives the task from the field; Enter alone starts a new line.
  const sendKeys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = applePlatform ? event.metaKey : event.ctrlKey;
    if (event.key !== "Enter" || !mod || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  const whoNote = (row: RosterRow, chooses: boolean) => {
    if (chooses) return t("shell.give.choosesNote", { name: nameOf(row.id) });
    const role = row.bot.description || (row.bot.isDefault ? t("bots.mainBot") : "");
    const state =
      row.face === "offline"
        ? t("roster.line.unreachable")
        : row.subtitle.kind === "ask"
          ? t(`roster.need.${row.subtitle.need.kind}`)
          : row.subtitle.kind === "activity" || row.subtitle.kind === "elsewhere"
            ? rosterWords.subtitle(row.subtitle)
            : t("shell.give.free");
    return role ? t("shell.give.roleState", { role, state }) : state;
  };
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
  const doneLine = (made: Given) => {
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
  };

  return given ? (
    <div className="-mx-1 pb-[calc(4px+env(safe-area-inset-bottom))] min-[900px]:mx-1 min-[900px]:pb-1">
      <div
        role="status"
        data-give-sent={given.kind}
        className="flex flex-col items-center px-2 pt-4 pb-1 text-center min-[900px]:pt-5"
      >
        {given.botId ? (
          <BotFace
            botId={given.botId}
            hue={hueForBot(rows.find((row) => row.id === given.botId)?.bot ?? { id: given.botId })}
            size={wide ? 80 : 72}
            state="done"
          />
        ) : null}
        <p className="mt-3.5 font-heading text-headline text-balance">
          {given.botId
            ? t("shell.give.took", { name: nameOf(given.botId) })
            : t("board.newCard.added")}
        </p>
        <p className="mt-1 max-w-75 text-footnote text-pretty text-ink-2 compact:text-subhead min-[900px]:max-w-90">
          {doneLine(given)}
        </p>
      </div>
      <div className="mt-6 flex gap-2 min-[900px]:justify-center">
        {given.kind === "card" ? (
          <Link
            to="/board/$cardId"
            params={{ cardId: given.cardId }}
            onClick={close}
            className={cn(buttonVariants(), DONE_ACTION)}
          >
            {t("shell.give.seeBoard")}
          </Link>
        ) : (
          <Link
            to="/bots/$botId/routines/$routineId"
            params={{ botId: given.botId, routineId: given.routineId }}
            onClick={close}
            className={cn(buttonVariants(), DONE_ACTION)}
          >
            {t("shell.give.seeRoutine")}
          </Link>
        )}
        <Button variant="primary" className={DONE_ACTION} onClick={reset}>
          {t("shell.give.again")}
        </Button>
      </div>
    </div>
  ) : (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className="-mx-1 flex flex-col gap-4.5 pb-[calc(4px+env(safe-area-inset-bottom))] min-[900px]:mx-1 min-[900px]:gap-5 min-[900px]:pb-1"
    >
      <div>
        <label htmlFor={ids.what} className={LABEL}>
          {t("shell.give.what")}
        </label>
        <div
          data-give-field
          className={cn(
            "rounded-2xl bg-fill-1 px-3.5 py-3 ring-1 ring-transparent transition-shadow duration-150 ring-inset focus-within:ring-line-strong min-[900px]:px-4 min-[900px]:py-3.5",
            missing && !text.trim() && "ring-danger focus-within:ring-danger",
            dragging && "ring-2 ring-focus-ring focus-within:ring-focus-ring",
          )}
        >
          <textarea
            id={ids.what}
            name="task"
            value={text}
            maxLength={10_000}
            placeholder={t("shell.give.whatHint")}
            aria-describedby={missing && !text.trim() ? ids.error : undefined}
            aria-invalid={(missing && !text.trim()) || undefined}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={sendKeys}
            className={cn(
              composerField("stacked"),
              "block field-sizing-content max-h-48 min-h-18 bg-transparent text-ink outline-none placeholder:text-ink-3",
            )}
          />
          <div className="-me-1.5 mt-2.5 flex flex-wrap items-center gap-2">
            <IconButton
              variant="raised"
              data-give-attach
              label={t("shell.give.attach")}
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="size-11 min-[900px]:size-10 compact:size-10 [&_svg]:size-4.5"
            >
              <Paperclip aria-hidden strokeWidth={1.8} />
            </IconButton>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                attach([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
            {attached.map((item) => {
              const Icon = FILE_ICONS[fileCategory(item.file.name)];
              return (
                <span
                  key={item.key}
                  data-give-file={item.file.name}
                  className="flex h-11 min-w-0 flex-[1_1_12rem] animate-pop items-center gap-2 rounded-full bg-elevated ps-3.5 min-[900px]:h-10 min-[900px]:flex-[0_1_auto]"
                >
                  <Icon aria-hidden className="size-4 flex-none text-ink-2" strokeWidth={1.8} />
                  <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                    {item.file.name}
                  </span>
                  <span className="flex-none text-caption text-ink-3 tabular-nums compact:text-footnote">
                    {fileSize(item.file.size, i18n.language)}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("shell.give.detach", { name: item.file.name })}
                    title={t("shell.give.detach", { name: item.file.name })}
                    onClick={() =>
                      setAttached((list) => list.filter((each) => each.key !== item.key))
                    }
                    className="grid h-11 w-10 flex-none place-items-center rounded-full text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 min-[900px]:h-10 min-[900px]:w-9"
                  >
                    <X aria-hidden className="size-3.5" strokeWidth={2} />
                  </button>
                </span>
              );
            })}
            <span className="ms-auto hidden pe-1.5 text-caption text-ink-3 min-[900px]:block compact:text-footnote">
              {t("shell.give.dropHint")}
            </span>
          </div>
        </div>
        {missing && !text.trim() ? (
          <p id={ids.error} role="alert" className={cn(NOTE, "text-danger")}>
            {t("shell.give.needWords")}
          </p>
        ) : null}
      </div>

      {needsTarget ? (
        <p role="alert" className={cn(NOTE, "text-danger")}>
          {t("shell.give.needBot")}
        </p>
      ) : null}
      {options.length > 0 ? (
        <div>
          <p id={ids.who} className={LABEL}>
            {t("shell.give.who")}
          </p>
          <div
            role="radiogroup"
            aria-labelledby={ids.who}
            aria-describedby={pickedRow ? ids.whoNote : undefined}
            className="scroll-fade-x -mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] min-[900px]:mx-0 min-[900px]:flex-wrap min-[900px]:gap-1.5 min-[900px]:px-0"
          >
            {options.map((option) => (
              <label
                key={option.row.id}
                data-give-who={option.row.id}
                className="pressable inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-full bg-fill-1 ps-1.5 pe-3.5 text-subhead font-medium text-ink select-none hover:not-has-checked:bg-fill-2 has-checked:bg-accent has-checked:text-accent-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring compact:text-body"
              >
                <input
                  type="radio"
                  name={ids.who}
                  value={option.row.id}
                  checked={botId === option.row.id}
                  onChange={() => setPicked(option.row.id)}
                  className="sr-only"
                />
                <BotFace
                  botId={option.row.id}
                  hue={hueForBot(option.row.bot)}
                  size={wide ? 28 : 32}
                  state={option.row.face}
                />
                {option.chooses
                  ? t("shell.give.chooses", { name: nameOf(option.row.id) })
                  : nameOf(option.row.id)}
              </label>
            ))}
          </div>
          {pickedRow ? (
            <p id={ids.whoNote} className={NOTE}>
              {whoNote(pickedRow, choosing)}
            </p>
          ) : null}
        </div>
      ) : null}

      {botId ? (
        <div>
          <p aria-hidden className={LABEL}>
            {t("shell.give.when")}
          </p>
          <Segmented
            legend={t("shell.give.when")}
            value={when}
            onChange={pickWhen}
            options={[
              { value: "now", label: t("shell.give.now"), name: t("shell.give.now") },
              { value: "once", label: t("shell.give.once"), name: t("shell.give.once") },
              { value: "repeat", label: t("shell.give.repeat"), name: t("shell.give.repeat") },
            ]}
          />
          {when !== "now" && draft ? (
            <div data-give-at className="mt-2 flex flex-wrap items-center gap-1.5">
              {when === "once" ? (
                <>
                  <span id={ids.day} className="sr-only">
                    {t("shell.give.day")}
                  </span>
                  <DateField
                    labelledBy={ids.day}
                    value={draft.onceDate}
                    min={dayKey(Date.now(), draftZone(draft))}
                    onChange={(onceDate) => setDraftPart({ onceDate })}
                    className="h-11 min-w-44 flex-1 rounded-full px-3.5 min-[900px]:w-auto min-[900px]:flex-none"
                  />
                </>
              ) : (
                <div role="radiogroup" aria-label={t("shell.give.often")} className="flex gap-1.5">
                  {(["daily", "weekdays", "weekly"] as const).map((value) => (
                    <label
                      key={value}
                      className="pressable inline-flex h-11 flex-none cursor-pointer items-center rounded-full bg-fill-1 px-3 text-footnote font-medium text-ink select-none hover:not-has-checked:bg-fill-2 has-checked:bg-elevated has-checked:ring-2 has-checked:ring-ink has-checked:ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring compact:text-subhead min-[900px]:px-3.5"
                    >
                      <input
                        type="radio"
                        name={ids.often}
                        value={value}
                        checked={often === value}
                        onChange={() => {
                          setLate(false);
                          setOften(value);
                        }}
                        className="sr-only"
                      />
                      {t(`shell.give.${value}`)}
                    </label>
                  ))}
                </div>
              )}
              {/* The time and its word move to the next line together when the row is full. */}
              <span className="flex items-center gap-1.5">
                <span
                  id={ids.time}
                  className="sr-only min-[900px]:not-sr-only min-[900px]:px-1 min-[900px]:text-footnote min-[900px]:text-ink-3 compact:text-subhead"
                >
                  {t("shell.give.at")}
                </span>
                <TimeField
                  labelledBy={ids.time}
                  name="at"
                  minutes={draft.hour * 60 + draft.minute}
                  onChange={(minutes) =>
                    setDraftPart({ hour: Math.floor(minutes / 60), minute: minutes % 60 })
                  }
                  className="rounded-full"
                />
              </span>
            </div>
          ) : null}
          {scheduled ? (
            <div className="mt-2 empty:hidden">
              <ClockChoice draft={scheduled} onChange={(zone) => setDraftPart({ zone })} />
            </div>
          ) : null}
          <p role={late ? "alert" : undefined} className={cn(NOTE, late && "text-danger")}>
            {whenNote}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-end min-[900px]:pt-1">
        {failed ? (
          <p
            role="alert"
            className={cn(NOTE, "mt-0 text-danger min-[900px]:flex-1 compact:hidden")}
          >
            {failed}
          </p>
        ) : null}
        <span className="hidden min-w-0 flex-1 items-center gap-1 text-footnote text-ink-3 compact:flex">
          {failed ? (
            <span role="alert" className="text-danger">
              {failed}
            </span>
          ) : (
            <>
              <Keys combo="mod+enter" small />
              {t("shell.give.keysToGive")}
            </>
          )}
        </span>
        <Button
          variant="secondary"
          onClick={close}
          className="hidden h-12 px-5 min-[900px]:inline-flex compact:text-title"
        >
          {t("shell.give.cancel")}
        </Button>
        <MainAction
          type="submit"
          disabled={busy || needsTarget}
          aria-busy={busy || undefined}
          icon={busy ? <Spinner /> : <ArrowUpRight aria-hidden />}
          className="h-14 w-full justify-between ps-5.5 pe-2 text-body min-[900px]:h-12 min-[900px]:w-auto min-[900px]:justify-start min-[900px]:gap-3.5 min-[900px]:ps-5 min-[900px]:pe-1.5 [&>span]:size-10 min-[900px]:[&>span]:size-9"
        >
          {t("shell.give.send")}
        </MainAction>
      </div>
    </form>
  );
}

/** The two ways on from a given task: 52 px halves on a phone, 48 px pills side by side wide. */
const DONE_ACTION =
  "h-13 flex-1 text-subhead compact:text-title min-[900px]:h-12 min-[900px]:flex-none min-[900px]:px-5.5";
