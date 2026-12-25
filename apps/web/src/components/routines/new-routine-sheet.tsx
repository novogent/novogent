import type { Preset, Routine } from "@novogent/api/schemas/routines";
import {
  FIELD_WORDS,
  IDEAS,
  looksAtApp,
  WHEN_KINDS,
  type GalleryKey,
  type RoutineDraft,
} from "@novogent/core";
import { useNewRoutine, type NewRoutineView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";

import { CheckField, Choices, Field } from "./controls";
import { Glyph } from "./parts";
import { WhenFields } from "./when-fields";

/**
 * Sets up a routine for one Bot: first a ready-made one from the gallery (or "something else"),
 * then a short form, which also asks how results arrive and when the person hears about a run.
 */
export function NewRoutineSheet({
  botId,
  botName,
  open,
  onOpenChange,
  onCreated,
}: {
  botId: string;
  botName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (routine: Routine) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const form = useNewRoutine({
    botId,
    botName,
    open,
    onCreated: (routine, tried) => {
      onOpenChange(false);
      // What a trial found, and the switch that turns the routine on, are on its own page.
      if (tried)
        void navigate({
          to: "/bots/$botId/routines/$routineId",
          params: { botId, routineId: routine.id },
        });
      else onCreated?.(routine);
    },
  });
  const { view, preset, loading, problem, failure } = form;
  const unfilled = problem === "instruction" || problem === "field" || problem === "start";

  const footer =
    view.page === "pick" ? undefined : (
      <div>
        {failure ? (
          <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
            {failure}
          </p>
        ) : form.footnote ? (
          <p
            className="mb-2.5 text-center text-footnote text-ink-2"
            aria-live={unfilled ? undefined : "polite"}
          >
            {form.footnote}
          </p>
        ) : null}
        <Button
          data-routine-submit
          variant="primary"
          size="lg"
          onClick={form.submit}
          disabled={Boolean(problem) || loading || form.trying}
          busy={form.pending && !form.trying}
        >
          {form.pending && !form.trying ? t("routines.form.adding") : t("routines.form.add")}
        </Button>
        <Button
          data-routine-try
          size="lg"
          onClick={form.tryFirst}
          disabled={Boolean(problem) || loading || (form.pending && !form.trying)}
          busy={form.trying}
          className="mt-2"
        >
          {t("routines.trial.first")}
        </Button>
      </div>
    );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={form.title}
      description={
        view.page === "pick" ? t("routines.gallery.intro", { name: botName }) : undefined
      }
      footer={footer}
    >
      {view.page === "pick" ? (
        <Gallery
          botName={botName}
          keys={form.keys}
          failed={form.galleryFailed}
          onPick={form.pick}
        />
      ) : (
        <PageForm
          key={view.page === "preset" ? view.key : "own"}
          view={view}
          preset={preset}
          loading={loading}
          draft={form.draft}
          onDraft={form.setDraft}
          botId={botId}
          botName={botName}
          channels={form.channels}
          groups={form.groups}
          review={form.review}
          checks={form.owner}
          past={problem === "past"}
          onBack={() => form.pick({ page: "pick" })}
          onSubmit={form.submit}
        />
      )}
    </Sheet>
  );
}

function Gallery({
  botName,
  keys,
  failed,
  onPick,
}: {
  botName: string;
  keys: GalleryKey[];
  failed: boolean;
  onPick: (view: NewRoutineView) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="pb-1">
      {failed ? (
        <Notice role="status" className="mb-3">
          {t("routines.gallery.failed")}
        </Notice>
      ) : null}
      <ul className="grid grid-cols-2 gap-2">
        {keys.map((key, i) => (
          <li
            key={key}
            className="animate-rise"
            style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}
          >
            <button
              type="button"
              data-preset={key}
              onClick={() => onPick({ page: "preset", key })}
              className="pressable flex h-full min-h-31 w-full flex-col items-start rounded-xl bg-fill-1 p-4 text-start hover:bg-fill-2"
            >
              <Glyph preset={key} size={36} />
              <span className="mt-3 block text-subhead font-semibold text-balance">
                {t(`routines.gallery.${key}.title`)}
              </span>
              <span className="mt-0.5 line-clamp-3 text-footnote text-ink-2">
                {t(`routines.gallery.${key}.description`)}
              </span>
            </button>
          </li>
        ))}
        <li className="col-span-2">
          <button
            type="button"
            data-preset="own"
            onClick={() => onPick({ page: "own" })}
            className="pressable flex min-h-16 w-full items-center gap-3 rounded-xl p-4 text-start ring-1 ring-line-strong ring-inset hover:bg-fill-1"
          >
            <Glyph preset="own" size={36} />
            <span className="min-w-0 flex-1">
              <span className="block text-subhead font-semibold">
                {t("routines.gallery.own.title")}
              </span>
              <span className="block text-footnote text-ink-2">
                {t("routines.gallery.own.description", { name: botName })}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
          </button>
        </li>
      </ul>
    </div>
  );
}

function PageForm({
  view,
  preset,
  loading,
  draft,
  onDraft,
  botId,
  botName,
  channels,
  groups,
  review,
  checks,
  past,
  onBack,
  onSubmit,
}: {
  view: Exclude<NewRoutineView, { page: "pick" }>;
  preset: Preset | undefined;
  loading: boolean;
  draft: RoutineDraft;
  onDraft: (draft: RoutineDraft) => void;
  botId: string;
  botName: string;
  channels: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  review: boolean;
  /** Only an owner sets a check, which runs on the server itself. */
  checks: boolean;
  past: boolean;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const heading = useRef<HTMLParagraphElement>(null);
  const what = useId();
  // The tile that opened this page is gone; focus starts on the page's own words.
  useEffect(() => heading.current?.focus(), []);
  const key = view.page === "preset" ? view.key : "own";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 rounded-xl bg-fill-1 p-4">
        <Glyph preset={key} />
        <p
          ref={heading}
          tabIndex={-1}
          className="min-w-0 flex-1 text-footnote text-ink-2 outline-none"
        >
          {view.page === "own"
            ? t("routines.gallery.own.description", { name: botName })
            : t(`routines.gallery.${view.key}.description`)}
        </p>
        <Button variant="accent" size="sm" onClick={onBack} className="-me-1">
          {t("routines.gallery.change")}
        </Button>
      </div>

      {loading ? (
        <SkeletonGroup label={t("common.loading")} className="space-y-6">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="ms-4 h-3 w-24" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ))}
        </SkeletonGroup>
      ) : (
        <>
          {view.page === "own" ? (
            <Field label={t("routines.form.what", { name: botName })} labelFor={what}>
              <Textarea
                id={what}
                value={draft.instruction}
                maxLength={8000}
                rows={3}
                onChange={(event) => onDraft({ ...draft, instruction: event.target.value })}
                placeholder={t("routines.form.whatHint")}
                className="min-h-24"
              />
              {draft.instruction.trim() ? null : (
                <div
                  role="group"
                  aria-label={t("routines.ideas.label")}
                  className="flex flex-wrap gap-2"
                >
                  {IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => onDraft({ ...draft, instruction: t(idea) })}
                      className="pressable min-h-11 rounded-full bg-fill-2 px-4 text-footnote text-ink-2 hover:bg-fill-3 hover:text-ink"
                    >
                      {t(idea)}
                    </button>
                  ))}
                </div>
              )}
            </Field>
          ) : (
            preset?.fields.map((field) => (
              <PresetInput
                key={field.name}
                preset={view.key}
                field={field}
                value={draft.values[field.name] ?? ""}
                onChange={(value) =>
                  onDraft({ ...draft, values: { ...draft.values, [field.name]: value } })
                }
                onEnter={onSubmit}
              />
            ))
          )}
          <WhenFields
            draft={draft}
            onChange={onDraft}
            kinds={view.page === "own" ? WHEN_KINDS : ["time"]}
            singleDay={preset?.days === "one"}
            botId={botId}
            botName={botName}
            owner={checks}
            channels={channels}
            groups={groups}
            review={review}
            past={past}
            notify
          />
          {checks && !looksAtApp(draft) ? (
            <CheckField
              value={draft.check}
              onChange={(check) => onDraft({ ...draft, check })}
              botName={botName}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/** One of a ready-made routine's own fields, in Novogent's words when it has them. */
function PresetInput({
  preset,
  field,
  value,
  onChange,
  onEnter,
}: {
  preset: GalleryKey;
  field: Preset["fields"][number];
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const words = FIELD_WORDS[preset][field.name];
  const label = words ? t(words.label) : field.label.replace(/[?…:]+$/, "");
  if (field.kind === "choice") {
    const options = words?.options;
    return (
      <Field label={label} labelId={id}>
        <Choices
          labelledBy={id}
          value={value || field.options[0] || ""}
          onChange={onChange}
          options={field.options.map((option) => {
            const optionKey = options?.[option];
            return { value: option, label: optionKey ? t(optionKey) : option };
          })}
        />
      </Field>
    );
  }
  return (
    <Field label={label} labelFor={id}>
      <Input
        id={id}
        value={value}
        maxLength={500}
        autoComplete="off"
        enterKeyHint="done"
        placeholder={words?.placeholder ? t(words.placeholder) : field.help || field.default}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onEnter();
        }}
      />
    </Field>
  );
}
