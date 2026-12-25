import { conversationPlace } from "@novogent/api/schemas/conversation";
import { fileCategory } from "@novogent/api/schemas/file-kinds";
import { dayKey, draftZone, fileSize } from "@novogent/core";
import { useGiveTask, type GiveStart } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants, IconButton, MainAction } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CornerUpLeft, Paperclip, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { HandlingChoice } from "@/components/board/plan-fields";
import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { composerField } from "@/components/chat/composer-parts";
import { DateField } from "@/components/date-field";
import { FILE_ICONS } from "@/components/files/icons";
import { usePlaceName } from "@/components/for-you/reminders";
import { Keys } from "@/components/palette/keys";
import { applePlatform } from "@/components/palette/state";
import { useBotMachines } from "@/components/roster/machines";
import { ClockChoice } from "@/components/routines/clock-choice";
import { useShell } from "@/components/shell/shell-context";
import { TimeField } from "@/components/time-field";

/** A group's name above it, 4 px in from the edge of the field under it. */
const LABEL = "block ps-1 pb-2 text-subhead font-medium text-ink compact:text-body";
/** The line under a group that says what the choice will do. */
const NOTE = "mt-2 ps-1 text-caption text-pretty text-ink-2 compact:text-footnote";

/**
 * Give a task (the round button beside the phone's tabs): what should be done, in the person's own
 * words, who does it, when, and for a task now whether its Bot plans it with them, prepares it or
 * finishes it. Files picked or dropped on the sheet upload into the working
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
  start,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Bot it opens for; the person may still pick another. */
  botId: string | null;
  /** What was taken from a chat, filled in for the person to change. */
  start?: GiveStart;
}) {
  const { t } = useTranslation();
  // The sheet mounts its content on each opening and drops it on closing, so the form starts empty
  // every time and a send still on its way is let go instead of answering the next opening.
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("shell.give.title")} width="wide">
      <GiveTask close={() => onOpenChange(false)} botId={botId} start={start} />
    </Sheet>
  );
}

/** That the card will lead back to the chat its words were taken from, and the way to leave it out. */
function SourceLine({ chat, onDrop }: { chat: string; onDrop: () => void }) {
  const { t } = useTranslation();
  const name = usePlaceName(chat);
  const group = conversationPlace(chat)?.kind === "group";
  return (
    <div data-give-source className="flex min-h-11 items-center gap-2 ps-1 text-ink-2">
      <CornerUpLeft aria-hidden className="size-4 flex-none" strokeWidth={1.8} />
      <span className="min-w-0 flex-1 truncate text-footnote">
        {t(group ? "shell.give.sourceGroup" : "shell.give.source", { name })}
      </span>
      <IconButton label={t("shell.give.dropSource")} onClick={onDrop}>
        <X aria-hidden />
      </IconButton>
    </div>
  );
}

function GiveTask({
  close,
  botId: asked,
  start,
}: {
  close: () => void;
  botId: string | null;
  start: GiveStart | undefined;
}) {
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
  const { roster, wide } = useShell();
  const give = useGiveTask({ asked, roster, machines: useBotMachines(), start });
  const { text, setText, options, botId, whoNote, needsTarget, nameOf, attach, attached } = give;
  const { when, often, draft, setDraftPart, scheduled, late, busy, failed, given } = give;
  // A file dragged from the computer is over the sheet.
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    give.submit();
  };
  // Mod+Enter gives the task from the field; Enter alone starts a new line.
  const sendKeys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = applePlatform ? event.metaKey : event.ctrlKey;
    if (event.key !== "Enter" || !mod || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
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
            hue={hueForBot(
              options.find(({ row }) => row.id === given.botId)?.row.bot ?? { id: given.botId },
            )}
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
          {give.doneLine(given)}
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
        <Button variant="primary" className={DONE_ACTION} onClick={give.reset}>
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
            give.wordless && "ring-danger focus-within:ring-danger",
            dragging && "ring-2 ring-focus-ring focus-within:ring-focus-ring",
          )}
        >
          <textarea
            id={ids.what}
            name="task"
            value={text}
            maxLength={10_000}
            placeholder={t("shell.give.whatHint")}
            aria-describedby={give.wordless ? ids.error : undefined}
            aria-invalid={give.wordless || undefined}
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
                    onClick={() => give.detach(item.key)}
                    className="grid h-11 w-10 flex-none place-items-center rounded-full text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 min-[900px]:h-10 min-[900px]:w-9"
                  >
                    <X aria-hidden className="size-3.5" strokeWidth={2} />
                  </button>
                </span>
              );
            })}
            {give.bringing.map(({ key, name }) => (
              <span
                key={key}
                role="status"
                className="flex h-11 min-w-0 flex-[1_1_12rem] items-center gap-2 rounded-full bg-elevated ps-3.5 min-[900px]:h-10 min-[900px]:flex-[0_1_auto]"
              >
                <Spinner className="size-4 flex-none" />
                <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                  {t("shell.give.bringing", { name })}
                </span>
                <button
                  type="button"
                  aria-label={t("shell.give.detach", { name })}
                  onClick={() => give.leaveOut(key)}
                  className="grid h-11 w-10 flex-none place-items-center rounded-full text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring min-[900px]:h-10 min-[900px]:w-9"
                >
                  <X aria-hidden className="size-3.5" strokeWidth={2} />
                </button>
              </span>
            ))}
            <span className="ms-auto hidden pe-1.5 text-caption text-ink-3 min-[900px]:block compact:text-footnote">
              {t("shell.give.dropHint")}
            </span>
          </div>
        </div>
        {give.wordless ? (
          <p id={ids.error} role="alert" className={cn(NOTE, "text-danger")}>
            {t("shell.give.needWords")}
          </p>
        ) : null}
        {give.source ? <SourceLine chat={give.source.chat} onDrop={give.dropSource} /> : null}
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
            aria-describedby={whoNote ? ids.whoNote : undefined}
            className="scroll-fade-x -mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] min-[900px]:mx-0 min-[900px]:flex-wrap min-[900px]:gap-1.5 min-[900px]:px-0"
          >
            {options.map((option) => (
              <label
                key={option.row.id}
                data-give-who={option.row.id}
                className="relative pressable inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-full bg-fill-1 ps-1.5 pe-3.5 text-subhead font-medium text-ink select-none hover:not-has-checked:bg-fill-2 has-checked:bg-accent has-checked:text-accent-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring compact:text-body"
              >
                <input
                  type="radio"
                  name={ids.who}
                  value={option.row.id}
                  checked={botId === option.row.id}
                  onChange={() => give.pick(option.row.id)}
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
          {whoNote ? (
            <p id={ids.whoNote} className={NOTE}>
              {whoNote}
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
            onChange={give.pickWhen}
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
                      className="relative pressable inline-flex h-11 flex-none cursor-pointer items-center rounded-full bg-fill-1 px-3 text-footnote font-medium text-ink select-none hover:not-has-checked:bg-fill-2 has-checked:bg-elevated has-checked:ring-2 has-checked:ring-ink has-checked:ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring compact:text-subhead min-[900px]:px-3.5"
                    >
                      <input
                        type="radio"
                        name={ids.often}
                        value={value}
                        checked={often === value}
                        onChange={() => give.setOften(value)}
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
            {give.whenNote}
          </p>
        </div>
      ) : null}

      {when === "now" ? (
        <div>
          <p aria-hidden className={LABEL}>
            {t("board.handling.label")}
          </p>
          <HandlingChoice value={give.handling} onChange={give.setHandling} />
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
