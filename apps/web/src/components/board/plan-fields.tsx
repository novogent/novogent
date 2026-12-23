import { CARD_PRIORITIES, type Board, type CardPriority } from "@novogent/api/schemas/board";
import {
  addDays,
  checkAttachments,
  dayKey,
  fileSize,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  onceInstant,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { Plus } from "lucide-react";
import { useId } from "react";
import { toast } from "sonner";

import { DateField } from "@/components/date-field";
import { TimeField } from "@/components/time-field";

// What a task's form and its page share: how soon it is started, when, after which tasks and with
// which files.

/** How soon a Bot takes the task beside its others. */
export function PriorityChoice({
  value,
  onChange,
  surface,
  className,
}: {
  value: CardPriority;
  onChange: (value: CardPriority) => void;
  surface?: "card" | "ground";
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Segmented
      legend={t("board.priority.label")}
      value={value}
      onChange={onChange}
      surface={surface}
      className={className}
      options={CARD_PRIORITIES.map((each) => ({
        value: each,
        label: t(`board.priority.${each}`),
        name: t(`board.priority.${each}`),
      }))}
    />
  );
}

/** A moment as it is typed: a day on the reader's clock and minutes from its midnight. */
export interface Moment {
  day: string;
  minutes: number;
}

export const tomorrowMorning = (): Moment => ({
  day: addDays(dayKey(Date.now()), 1),
  minutes: 9 * 60,
});

export const instantOf = ({ day, minutes }: Moment): number =>
  onceInstant(day, Math.floor(minutes / 60), minutes % 60);

/** The day and time a task is put off until. */
export function MomentFields({
  value,
  onChange,
}: {
  value: Moment;
  onChange: (value: Moment) => void;
}) {
  const { t } = useTranslation();
  const day = useId();
  const time = useId();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span id={day} className="sr-only">
        {t("board.putOff.day")}
      </span>
      <DateField
        labelledBy={day}
        value={value.day}
        min={dayKey(Date.now())}
        onChange={(next) => onChange({ ...value, day: next })}
        className="h-11 min-w-44 flex-1 rounded-full px-3.5"
      />
      <span id={time} className="sr-only">
        {t("board.putOff.time")}
      </span>
      <TimeField
        labelledBy={time}
        name="until"
        minutes={value.minutes}
        onChange={(minutes) => onChange({ ...value, minutes })}
        className="rounded-full"
      />
    </div>
  );
}

/** A task another one can wait for. */
export interface Waitable {
  id: string;
  title: string;
}

/** The tasks a task can be made to wait for: those not done yet, without the ones in `except`. */
export const waitableCards = (board: Board | undefined, except: ReadonlySet<string>): Waitable[] =>
  (board?.columns ?? [])
    .filter(({ status }) => status !== "done")
    .flatMap(({ cards }) => cards)
    .filter((card) => !card.transferTo && !except.has(card.id));

/** Picks one more task to wait for, from a list that opens with a search field once it is long. */
export function AddWait({
  cards,
  onAdd,
  disabled,
  className,
}: {
  cards: readonly Waitable[];
  onAdd: (card: Waitable) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  if (cards.length === 0) return null;
  return (
    <Select
      bare
      data-action="add-wait"
      aria-label={t("board.waits.add")}
      value={null}
      disabled={disabled}
      options={cards.map(({ id, title }) => ({ value: id, label: title }))}
      display={() => (
        <>
          <Plus aria-hidden className="size-4 shrink-0" strokeWidth={2} />
          {t("board.waits.add")}
        </>
      )}
      onValueChange={(id) => {
        const card = cards.find((each) => each.id === id);
        if (card) onAdd(card);
      }}
      className={cn(
        "pressable flex h-11 w-fit max-w-full items-center gap-2 rounded-full px-3.5 text-subhead font-medium disabled:opacity-50 compact:h-10 compact:text-body",
        className,
      )}
    />
  );
}

/** Takes the picked files a task can hold and says why each other one was left out. */
export function useTakeFiles() {
  const { t, i18n } = useTranslation();
  return (files: File[], held = 0): File[] => {
    const { accepted, refused } = checkAttachments(files, held);
    for (const { file, problem } of refused)
      toast.error(
        t(`board.files.${problem}`, {
          name: file.name,
          count: MAX_ATTACHMENTS,
          size: fileSize(MAX_ATTACHMENT_BYTES, i18n.language),
        }),
        { id: problem === "tooMany" ? "board-files-many" : undefined },
      );
    return accepted;
  };
}
