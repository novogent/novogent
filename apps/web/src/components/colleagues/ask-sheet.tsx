import {
  REQUEST_PROMPT_MAX,
  REQUEST_TITLE_MAX,
  type SentRequest,
} from "@novogent/api/schemas/colleagues";
import { personId } from "@novogent/api/schemas/person";
import { dayKey } from "@novogent/core";
import { useAskColleagues, usePeoplePictures } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { Check } from "lucide-react";
import { useId, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { DateField } from "@/components/date-field";
import { PersonMark } from "@/components/person-mark";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { TimeField } from "@/components/time-field";

/** A new request to colleagues: who, what is needed, what their Bots do for it and until when. */
export function AskSheet({
  open,
  onOpenChange,
  onAsked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAsked: (request: SentRequest) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} width="wide" title={t("colleagues.title")}>
      <AskForm onAsked={onAsked} />
    </Sheet>
  );
}

function AskForm({ onAsked }: { onAsked: (request: SentRequest) => void }) {
  const { t } = useTranslation();
  const ask = useAskColleagues(onAsked);
  const [whoId, dayId, dueNote] = [useId(), useId(), useId()];
  const people = ask.people.data?.people;
  return (
    <form
      id="ask-colleagues"
      className="flex flex-col gap-5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        ask.start();
      }}
    >
      <div role="group" aria-labelledby={whoId} className="space-y-1.5">
        <p id={whoId} className="text-subhead font-medium">
          {t("colleagues.ask.who")}
        </p>
        {ask.people.isError ? (
          <LoadError
            message={t("groups.people.loadFailed")}
            onRetry={() => void ask.people.refetch()}
          />
        ) : !people ? (
          <ListSkeleton rows={2} />
        ) : (
          <People
            people={people}
            picked={ask.picked}
            onToggle={ask.toggle}
            all={ask.all}
            onAll={ask.pickAll}
            disabled={ask.busy}
          />
        )}
        <p className="text-footnote text-pretty text-ink-2">{t("colleagues.ask.whoHint")}</p>
      </div>
      <Field label={t("colleagues.ask.title")}>
        {({ id }) => (
          <Input
            id={id}
            name="request-title"
            dir="auto"
            autoComplete="off"
            maxLength={REQUEST_TITLE_MAX}
            value={ask.title}
            placeholder={t("colleagues.ask.titlePlaceholder")}
            onChange={(event) => ask.setTitle(event.target.value)}
          />
        )}
      </Field>
      <Field label={t("colleagues.ask.prompt")} hint={t("colleagues.ask.promptHint")}>
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            name="request-prompt"
            aria-describedby={describedBy}
            dir="auto"
            maxLength={REQUEST_PROMPT_MAX}
            value={ask.prompt}
            placeholder={t("colleagues.ask.promptPlaceholder")}
            onChange={(event) => ask.setPrompt(event.target.value)}
            className="max-h-60"
          />
        )}
      </Field>
      <div role="group" aria-labelledby={dayId} aria-describedby={dueNote} className="space-y-1.5">
        <p id={dayId} className="text-subhead font-medium">
          {t("colleagues.ask.due")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <DateField
            labelledBy={dayId}
            value={ask.day}
            min={dayKey(Date.now())}
            onChange={ask.setDay}
            className="h-11 min-w-44 flex-1"
          />
          <TimeField
            labelledBy={dayId}
            name="due"
            minutes={ask.minutes}
            onChange={ask.setMinutes}
          />
        </div>
        <p id={dueNote} className="text-footnote text-pretty text-ink-2">
          {t(ask.reminds ? "colleagues.ask.dueHint" : "colleagues.ask.dueSoonHint")}
        </p>
      </div>
      {ask.failure ? <Notice tone="danger">{ask.failure}</Notice> : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" busy={ask.busy} data-action="send-request">
          {t("colleagues.ask.send")}
        </Button>
      </div>
    </form>
  );
}

/** The colleagues as check rows, with everybody first once there are several. */
function People({
  people,
  picked,
  onToggle,
  all,
  onAll,
  disabled,
}: {
  people: readonly { id: string; name: string }[];
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  all: boolean;
  onAll: (on: boolean) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const pictures = usePeoplePictures(people.length > 0);
  return (
    <ul className="max-h-72 overflow-y-auto overscroll-contain rounded-xl bg-fill-1">
      {people.length > 1 ? (
        <PersonRow
          name={t("colleagues.ask.everybody")}
          on={all}
          onChange={() => onAll(!all)}
          disabled={disabled}
          hook="everybody"
        />
      ) : null}
      {people.map(({ id, name }) => (
        <PersonRow
          key={id}
          name={name}
          mark={
            <PersonMark
              name={name}
              picture={pictures.get(personId(id)) ?? null}
              className="size-7 bg-fill-3 text-caption text-ink"
            />
          }
          on={picked.has(id)}
          onChange={() => onToggle(id)}
          disabled={disabled}
          hook={id}
        />
      ))}
    </ul>
  );
}

function PersonRow({
  name,
  mark,
  on,
  onChange,
  disabled,
  hook,
}: {
  name: string;
  mark?: ReactNode;
  on: boolean;
  onChange: () => void;
  disabled: boolean;
  hook: string;
}) {
  return (
    <li className="not-first:separator-t">
      <label className="relative flex min-h-11 cursor-pointer items-center gap-3 px-3.5 py-1.5 select-none hover:bg-fill-2 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring">
        <input
          type="checkbox"
          className="sr-only"
          checked={on}
          disabled={disabled}
          onChange={onChange}
          data-colleague={hook}
        />
        {mark}
        <span className="min-w-0 flex-1 truncate text-subhead font-medium">{name}</span>
        <span
          aria-hidden
          className={cn(
            "grid size-6 flex-none place-items-center rounded-full transition-colors",
            on ? "bg-accent text-accent-ink" : "ring-[1.5px] ring-line-strong ring-inset",
          )}
        >
          {on ? <Check className="size-4" strokeWidth={2.75} /> : null}
        </span>
      </label>
    </li>
  );
}
