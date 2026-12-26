import type { Bot } from "@novogent/api/schemas/bots";
import { KIND_STEPS_MAX } from "@novogent/api/schemas/kind-values";
import type { SaveKindInput, WorkKind } from "@novogent/api/schemas/work-plans";
import { type StepDraft, useKindChanges, useWorkKinds } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUp, Plus, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";

import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

type View =
  | { at: "list" }
  | { at: "edit"; kind: WorkKind | null }
  | { at: "start"; kind: WorkKind };

/** A kind's steps as a line of faces with their names; it wraps on a phone. */
function Steps({ kind, bots }: { kind: WorkKind; bots: Bot[] }) {
  const { t } = useTranslation();
  return (
    <ol className="flex flex-wrap gap-x-3 gap-y-1.5">
      {kind.steps.map((step, index) => {
        const bot = bots.find(({ id }) => id === step.botId);
        return (
          <li key={index} className="flex items-center gap-1.5 text-footnote text-ink-2">
            {bot ? (
              <BotFace botId={bot.id} hue={hueForBot(bot)} size={18} />
            ) : (
              <span aria-hidden className="size-4.5 rounded-full bg-fill-2" />
            )}
            <span>{step.name}</span>
            <span className="sr-only">{bot?.name ?? t("work.plan.someone")}</span>
          </li>
        );
      })}
    </ol>
  );
}

function KindList({
  bots,
  onView,
  onRemove,
}: {
  bots: Bot[];
  onView: (view: View) => void;
  onRemove: (kind: WorkKind) => void;
}) {
  const { t } = useTranslation();
  const kinds = useWorkKinds();
  if (kinds.isError)
    return (
      <LoadError
        message={t("work.kinds.loadError")}
        retry={t("common.retry")}
        onRetry={() => void kinds.refetch()}
      />
    );
  if (!kinds.data) return <ListSkeleton />;
  const add = (
    <Button
      data-action="add-kind"
      icon={<Plus aria-hidden />}
      onClick={() => onView({ at: "edit", kind: null })}
    >
      {t("work.kinds.add")}
    </Button>
  );
  if (kinds.data.length === 0)
    return (
      <EmptyState id="no-kinds" action={add}>
        {t("work.kinds.empty")}
      </EmptyState>
    );
  return (
    <div className="flex flex-col items-start gap-3">
      <ul className="flex w-full flex-col gap-2.5">
        {kinds.data.map((kind) => (
          <li key={kind.id} data-kind={kind.id} className="flex flex-col gap-2.5 card p-4">
            <div>
              <h3 className="text-subhead font-semibold break-words">{kind.title}</h3>
              {kind.project ? <p className="text-footnote text-ink-2">{kind.project}</p> : null}
            </div>
            <Steps kind={kind} bots={bots} />
            {kind.startable ? null : (
              <p className="text-footnote text-pretty text-ink-2">{t("work.kinds.notYours")}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                data-action="start-kind"
                disabled={!kind.startable}
                aria-label={t("work.kinds.startLabel", { title: kind.title })}
                onClick={() => onView({ at: "start", kind })}
              >
                {t("work.kinds.start")}
              </Button>
              <Button
                size="sm"
                data-action="edit-kind"
                disabled={!kind.changeable}
                aria-label={t("work.kinds.editLabel", { title: kind.title })}
                onClick={() => onView({ at: "edit", kind })}
              >
                {t("work.kinds.edit")}
              </Button>
              <Button
                size="sm"
                variant="quietDanger"
                data-action="remove-kind"
                disabled={!kind.changeable}
                aria-label={t("work.kinds.removeLabel", { title: kind.title })}
                onClick={() => onRemove(kind)}
              >
                {t("work.kinds.remove")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {add}
    </div>
  );
}

function StepFields({
  step,
  number,
  bots,
  missing,
  onChange,
  onUp,
  onRemove,
}: {
  step: StepDraft;
  number: number;
  bots: Bot[];
  missing: boolean;
  onChange: (step: StepDraft) => void;
  onUp?: () => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const options = useBotOptions(bots);
  const needed = (value: string) => (missing && !value.trim() ? t("work.kinds.required") : null);
  return (
    <li data-step={number} className="card p-4">
      <fieldset className="space-y-3">
        <div className="flex min-h-11 items-center gap-1">
          <legend className="float-start min-w-0 flex-1 text-subhead font-semibold">
            {t("work.kinds.step", { number })}
          </legend>
          {onUp ? (
            <IconButton label={t("work.kinds.up", { number })} onClick={onUp}>
              <ArrowUp aria-hidden />
            </IconButton>
          ) : null}
          {onRemove ? (
            <IconButton label={t("work.kinds.removeStep", { number })} onClick={onRemove}>
              <X aria-hidden />
            </IconButton>
          ) : null}
        </div>
        <Field label={t("work.kinds.stepName")} error={needed(step.name)}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              name={`step-${number}`}
              value={step.name}
              maxLength={60}
              autoComplete="off"
              placeholder={t("work.kinds.stepNamePlaceholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => onChange({ ...step, name: event.target.value })}
            />
          )}
        </Field>
        <Field label={t("work.kinds.stepBot")} error={needed(step.botId)}>
          {({ id, describedBy, invalid }) => (
            <Select
              id={id}
              name={`step-bot-${number}`}
              value={step.botId || null}
              placeholder={t("work.kinds.pickBot")}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              options={options}
              onValueChange={(botId) => onChange({ ...step, botId })}
            />
          )}
        </Field>
        <Field label={t("work.kinds.instruction")} error={needed(step.instruction)}>
          {({ id, describedBy, invalid }) => (
            <Textarea
              id={id}
              name={`step-instruction-${number}`}
              rows={2}
              value={step.instruction}
              maxLength={2000}
              placeholder={t("work.kinds.instructionPlaceholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => onChange({ ...step, instruction: event.target.value })}
            />
          )}
        </Field>
      </fieldset>
    </li>
  );
}

function KindForm({
  id,
  kind,
  bots,
  onSave,
}: {
  id: string;
  kind: WorkKind | null;
  bots: Bot[];
  onSave: (input: SaveKindInput) => void;
}) {
  const { t } = useTranslation();
  const keys = useRef(kind?.steps.length ?? 2);
  const [title, setTitle] = useState(kind?.title ?? "");
  const [projectId, setProjectId] = useState(kind?.project ? (kind.projectId ?? "") : "");
  const [missing, setMissing] = useState(false);
  const [steps, setSteps] = useState<StepDraft[]>(
    () =>
      kind?.steps.map((step, key) => ({ ...step, key, botId: step.botId ?? "" })) ??
      [0, 1].map((key) => ({ key, name: "", botId: "", instruction: "" })),
  );
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const projects = (goals.data?.goals ?? []).flatMap((goal) => goal.projects);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const whole =
      title.trim() &&
      steps.every((step) => step.name.trim() && step.botId && step.instruction.trim());
    setMissing(!whole);
    if (whole)
      onSave({
        ...(kind ? { id: kind.id } : {}),
        title,
        projectId: projectId || null,
        steps: steps.map(({ name, botId, instruction }) => ({ name, botId, instruction })),
      });
  };
  return (
    <form id={id} onSubmit={submit} noValidate className="space-y-5">
      <Field
        label={t("work.kinds.name")}
        error={missing && !title.trim() ? t("work.kinds.required") : null}
      >
        {({ id: field, describedBy, invalid }) => (
          <Input
            id={field}
            name="kind"
            value={title}
            maxLength={120}
            autoComplete="off"
            placeholder={t("work.kinds.namePlaceholder")}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </Field>
      {projects.length > 0 ? (
        <Field label={t("work.kinds.project")}>
          {({ id: field, describedBy }) => (
            <Select
              id={field}
              name="project"
              value={projectId}
              aria-describedby={describedBy}
              options={[
                { value: "", label: t("work.kinds.noProject") },
                ...projects.map((project) => ({ value: project.id, label: project.title })),
              ]}
              onValueChange={setProjectId}
            />
          )}
        </Field>
      ) : null}
      <ol className="flex flex-col gap-2.5">
        {steps.map((step, index) => (
          <StepFields
            key={step.key}
            step={step}
            number={index + 1}
            bots={bots}
            missing={missing}
            onChange={(next) =>
              setSteps((all) => all.map((each) => (each.key === next.key ? next : each)))
            }
            {...(index > 0
              ? {
                  onUp: () =>
                    setSteps((all) => {
                      const rest = all.filter(({ key }) => key !== step.key);
                      return rest.toSpliced(index - 1, 0, step);
                    }),
                }
              : {})}
            {...(steps.length > 2
              ? { onRemove: () => setSteps((all) => all.filter(({ key }) => key !== step.key)) }
              : {})}
          />
        ))}
      </ol>
      {steps.length < KIND_STEPS_MAX ? (
        <Button
          type="button"
          data-action="add-step"
          icon={<Plus aria-hidden />}
          onClick={() =>
            setSteps((all) => [
              ...all,
              { key: keys.current++, name: "", botId: "", instruction: "" },
            ])
          }
        >
          {t("work.kinds.addStep")}
        </Button>
      ) : null}
    </form>
  );
}

function StartForm({
  id,
  kind,
  bots,
  onStart,
}: {
  id: string;
  kind: WorkKind;
  bots: Bot[];
  onStart: (input: { kindId: string; title: string; body: string }) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [missing, setMissing] = useState(false);
  return (
    <form
      id={id}
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        setMissing(!title.trim());
        if (title.trim()) onStart({ kindId: kind.id, title, body });
      }}
    >
      <Steps kind={kind} bots={bots} />
      <Field
        label={t("work.kinds.workName")}
        error={missing && !title.trim() ? t("work.kinds.required") : null}
      >
        {({ id: field, describedBy, invalid }) => (
          <Input
            id={field}
            name="title"
            value={title}
            maxLength={200}
            autoComplete="off"
            placeholder={t("work.kinds.workNamePlaceholder")}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </Field>
      <Field label={t("work.kinds.details")} hint={t("work.kinds.detailsHint")}>
        {({ id: field, describedBy }) => (
          <Textarea
            id={field}
            name="body"
            rows={4}
            value={body}
            maxLength={8000}
            aria-describedby={describedBy}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
      </Field>
    </form>
  );
}

/**
 * The kinds of work that always take the same steps: each with its steps' Bots, starting a piece of
 * one, and setting one up. The first step's card opens once the work has begun.
 */
export function KindsSheet({ bots, onClose }: { bots: Bot[]; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const formId = useId();
  const given = new Set(
    useShell()
      .roster.rows.filter((row) => row.can.assign)
      .map((row) => row.id),
  );
  const [view, setView] = useState<View>({ at: "list" });
  const { save, remove, start } = useKindChanges({
    onStarted: ({ parts }) => {
      onClose();
      const first = parts[0];
      if (first) void navigate({ to: "/board/$cardId", params: { cardId: first.cardId } });
    },
  });
  const title =
    view.at === "list"
      ? t("work.kinds.title")
      : view.at === "start"
        ? view.kind.title
        : t(view.kind ? "work.kinds.editTitle" : "work.kinds.add");
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      {...(view.at === "list" ? { description: t("work.kinds.about") } : {})}
      footer={
        view.at === "list" ? undefined : (
          <div className="flex gap-2">
            <Button size="lg" onClick={() => setView({ at: "list" })}>
              {t("work.kinds.back")}
            </Button>
            <Button
              variant="primary"
              size="lg"
              type="submit"
              form={formId}
              busy={save.isPending || start.isPending}
            >
              {t(view.at === "start" ? "work.kinds.start" : "work.kinds.save")}
            </Button>
          </div>
        )
      }
    >
      {view.at === "list" ? (
        <KindList bots={bots} onView={setView} onRemove={(kind) => remove.mutate(kind)} />
      ) : view.at === "edit" ? (
        <KindForm
          id={formId}
          kind={view.kind}
          bots={bots.filter(({ id }) => given.has(id))}
          onSave={(input) => save.mutate(input, { onSuccess: () => setView({ at: "list" }) })}
        />
      ) : (
        <StartForm
          id={formId}
          kind={view.kind}
          bots={bots}
          onStart={(input) => start.mutate(input)}
        />
      )}
    </Sheet>
  );
}
