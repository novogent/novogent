import type { CreateRoutineInput, Preset, Routine } from "@novogent/api/schemas/routines";
import {
  checkInput,
  createInput,
  draftClock,
  draftProblem,
  draftWhen,
  describeWhen,
  FIELD_WORDS,
  gallery,
  GALLERY,
  IDEAS,
  nameFromInstruction,
  ownDraft,
  presetDraft,
  presetNameSource,
  startValues,
  WHEN_KINDS,
  type GalleryKey,
  type RoutineDraft,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";
import { useCompanyZone } from "@novogent/core/queries";
import { client, orpc } from "@/utils/orpc";

import { CheckField, Choices, Field } from "./controls";
import { Glyph } from "./parts";
import { useFailureText, useRoutineWords } from "./use-words";
import { WhenFields } from "./when-fields";

type View = { page: "pick" } | { page: "preset"; key: GalleryKey } | { page: "own" };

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
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const words = useRoutineWords();
  const choices = useQuery({
    ...orpc.routines.choices.queryOptions({ input: { botId } }),
    enabled: open,
    staleTime: 10 * 60_000,
    meta: { ownErrorState: true },
  });
  const company = useCompanyZone();
  const [view, setView] = useState<View>({ page: "pick" });
  const [draft, setDraft] = useState<RoutineDraft>(() => ownDraft(Date.now(), company));
  const [failure, setFailure] = useState<string | null>(null);
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const create = useMutation({
    mutationFn: async (input: CreateRoutineInput) => {
      const made = await client.routines.create(input);
      const check = checkInput(draft, made);
      if (!check) return made;
      return client.routines.setCheck(check).catch(async (error: unknown) => {
        // Without its check it would wake the Bot on every run, so a refused check makes no routine.
        await client.routines.remove({ botId, routineId: made.id }).catch(() => undefined);
        throw error;
      });
    },
  });

  // Each opening starts at the gallery.
  useEffect(() => {
    if (open) {
      setView({ page: "pick" });
      setFailure(null);
    }
  }, [open]);

  const presets = choices.data ? gallery(choices.data.presets) : null;
  const preset: Preset | undefined =
    view.page === "preset" ? presets?.find((p) => p.key === view.key) : undefined;

  // The form a page starts from. A preset picked before Hermes's catalog arrived starts once it does.
  const [draftFor, setDraftFor] = useState<string | null>(null);
  const start = (next: View, found: Preset | undefined) => {
    if (next.page === "own") {
      setDraft(ownDraft(Date.now(), company));
      setDraftFor("own");
    } else if (next.page === "preset" && found) {
      setDraft(presetDraft(found, Date.now(), company, startValues(next.key, found.fields)));
      setDraftFor(next.key);
    } else setDraftFor(null);
  };
  useEffect(() => {
    if (view.page === "preset" && preset && draftFor !== view.key) start(view, preset);
  });

  const pick = (next: View) => {
    setFailure(null);
    start(next, next.page === "preset" ? presets?.find((p) => p.key === next.key) : undefined);
    setView(next);
  };

  const loading = view.page === "preset" && (!preset || draftFor !== view.key);
  const problem =
    view.page === "pick" || loading
      ? null
      : draftProblem(draft, { now: Date.now(), preset, needsInstruction: view.page === "own" });
  const when = draftWhen(draft);

  const nameOf = (): string => {
    if (view.page === "own")
      return nameFromInstruction(draft.instruction) || t("routines.newRoutine");
    if (view.page !== "preset") return "";
    const source = presetNameSource(view.key, draft.values);
    if (source.kind === "words") return source.text;
    if (source.kind === "topic")
      return t("routines.gallery.news-digest.name", { topic: source.topic });
    return t(`routines.gallery.${view.key}.title`);
  };

  const submit = () => {
    if (problem || loading || create.isPending || view.page === "pick") return;
    const input = createInput(draft, {
      botId,
      name: nameOf(),
      ...(view.page === "preset" ? { preset: view.key } : {}),
    });
    if (!input) return;
    setFailure(null);
    create.mutate(input, {
      onSuccess: (routine) => {
        void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
        toast.success(t("routines.created", { name: botName }));
        onOpenChange(false);
        onCreated?.(routine);
      },
      onError: (error) => setFailure(failureText(error, t("routines.addFailed"))),
    });
  };

  const title =
    view.page === "pick"
      ? t("routines.newRoutine")
      : view.page === "own"
        ? t("routines.gallery.own.title")
        : t(`routines.gallery.${view.key}.title`);

  const footer =
    view.page === "pick" ? undefined : (
      <div>
        {failure ? (
          <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
            {failure}
          </p>
        ) : problem === "instruction" || problem === "field" ? (
          <p className="mb-2.5 text-center text-footnote text-ink-2">
            {problem === "instruction"
              ? t("routines.form.problem.instruction", { name: botName })
              : t("routines.form.problem.field")}
          </p>
        ) : when ? (
          <p className="mb-2.5 text-center text-footnote text-ink-2" aria-live="polite">
            {t(`routines.form.footnote.${draft.result}`, {
              schedule: describeWhen(when, words.words, draftClock(draft, words.now)),
              name: botName,
            })}
          </p>
        ) : null}
        <Button
          data-routine-submit
          variant="primary"
          size="lg"
          onClick={submit}
          disabled={Boolean(problem) || loading}
          busy={create.isPending}
        >
          {create.isPending ? t("routines.form.adding") : t("routines.form.add")}
        </Button>
      </div>
    );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        view.page === "pick" ? t("routines.gallery.intro", { name: botName }) : undefined
      }
      footer={footer}
    >
      {view.page === "pick" ? (
        <Gallery
          botName={botName}
          keys={presets ? presets.map((p) => p.key) : choices.isError ? [] : [...GALLERY]}
          failed={choices.isError}
          onPick={pick}
        />
      ) : (
        <PageForm
          key={view.page === "preset" ? view.key : "own"}
          view={view}
          preset={preset}
          loading={loading}
          draft={draft}
          onDraft={setDraft}
          botName={botName}
          channels={choices.data?.channels ?? []}
          review={choices.data?.review === true}
          checks={access.data?.superadmin === true}
          past={problem === "past"}
          onBack={() => pick({ page: "pick" })}
          onSubmit={submit}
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
  onPick: (view: View) => void;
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
  botName,
  channels,
  review,
  checks,
  past,
  onBack,
  onSubmit,
}: {
  view: Exclude<View, { page: "pick" }>;
  preset: Preset | undefined;
  loading: boolean;
  draft: RoutineDraft;
  onDraft: (draft: RoutineDraft) => void;
  botName: string;
  channels: { id: string; name: string }[];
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
            botName={botName}
            channels={channels}
            review={review}
            past={past}
            notify
          />
          {checks ? (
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
