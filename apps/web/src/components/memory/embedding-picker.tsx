import type { ModelChoice } from "@novogent/api/schemas/accounts";
import type { EmbeddingModel, EmbeddingModels } from "@novogent/api/schemas/memory";
import { prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { ModelSearch, moveBetweenModels, useMoney } from "@/components/model/model-list";
import { usePickerOptions } from "@/components/model/use-picker-options";
import { ListSkeleton } from "@/components/states";
import { orpc } from "@/utils/orpc";

/** The main Bot, whose model options are the installation's connected model services. */
const MAIN = "default";
/** A list longer than this gets a search field. */
const SEARCH_FROM = 8;
/** A service's model list changes rarely; reopening the sheet reuses it for a while. */
const CATALOG_STALE_MS = 10 * 60_000;

type Problem = { kind: "refused" | "wrongSize"; model: string };

/**
 * Memory's search model: a connected service, then one of the embedding models it offers with its
 * price, the one Novogent suggests first, or a model typed by name. Picking one tries it at the
 * vector size memory uses before it is kept.
 */
export function EmbeddingPicker({
  current,
  onDone,
}: {
  current: ModelChoice | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const options = usePickerOptions(MAIN);
  // A service whose sign-in expired lists no catalog until someone signs in again.
  const groups = (options.data?.groups ?? []).filter((group) => !group.signInExpired);
  const [service, setService] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const picked =
    service ?? current?.service ?? (groups.length === 1 ? (groups[0]?.service ?? null) : null);

  const catalog = useQuery({
    ...orpc.memory.embeddingModels.queryOptions({ input: { service: picked ?? "" } }),
    enabled: picked !== null,
    staleTime: CATALOG_STALE_MS,
    retry: false,
    meta: { ownErrorState: true },
  });

  const save = useMutation(
    orpc.memory.setModel.mutationOptions({
      onSuccess: (next) => {
        queryClient.setQueryData(orpc.memory.model.queryKey(), next);
        toast.success(
          t("memory.models.saved", { model: prettyModel(next.embedding?.model ?? "") }),
        );
        onDone();
      },
      onError: (error, input) => {
        const model = input.embedding?.model ?? "";
        if (error instanceof ORPCError && error.code === "MEMORY_EMBEDDING_REFUSED")
          setProblem({ kind: "refused", model });
        else if (error instanceof ORPCError && error.code === "MEMORY_EMBEDDING_SIZE")
          setProblem({ kind: "wrongSize", model });
        else toast.error(t("memory.models.saveFailed"));
      },
    }),
  );
  const pick = (model: string) => {
    if (!picked || save.isPending) return;
    setProblem(null);
    save.mutate({ embedding: { service: picked, model } });
  };
  const saving = save.isPending ? (save.variables?.embedding?.model ?? null) : null;
  const currentModel = current && current.service === picked ? current.model : null;

  return (
    <div className="space-y-5 pt-1">
      <Field
        label={t("memory.models.service")}
        hint={
          <>
            {t("memory.models.serviceHint")}{" "}
            <Link
              to="/settings/models"
              className={buttonVariants({ variant: "accent", size: "sm" })}
            >
              {t("memory.models.addService")}
            </Link>
          </>
        }
      >
        {({ id, describedBy }) => (
          <Select
            id={id}
            aria-describedby={describedBy}
            options={groups.map((group) => ({ value: group.service, label: group.name }))}
            value={picked}
            placeholder={options.isPending ? t("common.loading") : t("memory.models.pickService")}
            disabled={options.isPending || save.isPending}
            onValueChange={(next) => {
              setService(next);
              setProblem(null);
            }}
          />
        )}
      </Field>

      {problem ? (
        <p role="alert" className="px-4 text-footnote text-pretty text-danger">
          {t(
            problem.kind === "refused"
              ? "memory.models.embeddingRefused"
              : "memory.models.embeddingSize",
            { model: prettyModel(problem.model) },
          )}
        </p>
      ) : null}

      {picked === null ? null : catalog.isPending ? (
        <ListSkeleton label={t("memory.models.listLoading")} rows={4} />
      ) : (
        <Choices
          key={picked}
          catalog={catalog.data ?? null}
          current={currentModel}
          saving={saving}
          busy={save.isPending}
          onPick={pick}
        />
      )}

      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("memory.models.embeddingNote")}
      </p>
    </div>
  );
}

/** The service's models, the suggested one first and the rest from the cheapest; or a name to type. */
function Choices({
  catalog,
  current,
  saving,
  busy,
  onPick,
}: {
  /** Null when the service's list could not be read. */
  catalog: EmbeddingModels | null;
  current: string | null;
  saving: string | null;
  busy: boolean;
  onPick: (model: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const models = catalog?.models ?? [];
  const recommended = models.find((model) => model.id === catalog?.recommended) ?? null;
  const typedFirst = current !== null && !models.some((model) => model.id === current);

  const shown = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    return models
      .filter(
        (model) =>
          words === "" ||
          model.name.toLocaleLowerCase().includes(words) ||
          model.id.toLocaleLowerCase().includes(words),
      )
      .toSorted(
        (a, b) =>
          (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY) ||
          a.name.localeCompare(b.name),
      );
  }, [models, query]);

  if (catalog && !catalog.embeds)
    return (
      <p className="px-4 text-footnote text-pretty text-ink-2">{t("memory.models.noEmbeddings")}</p>
    );

  if (models.length === 0)
    return (
      <div className="space-y-3">
        <p className="px-4 text-footnote text-pretty text-ink-2">
          {t(catalog ? "memory.models.noList" : "memory.models.listFailed")}
        </p>
        <TypedModel initial={current ?? catalog?.recommended ?? ""} busy={busy} onSave={onPick} />
      </div>
    );

  const row = (model: EmbeddingModel) => (
    <Choice
      key={model.id}
      model={model}
      selected={model.id === current}
      saving={model.id === saving}
      busy={busy}
      onPick={() => onPick(model.id)}
    />
  );

  return (
    <div className="space-y-6" onKeyDown={moveBetweenModels}>
      {models.length > SEARCH_FROM ? <ModelSearch value={query} onChange={setQuery} /> : null}

      {recommended && query.trim() === "" ? (
        <Group id="embedding-recommended" title={t("memory.models.recommended")}>
          {row(recommended)}
        </Group>
      ) : null}

      {shown.length > 0 ? (
        <Group
          id="embedding-all"
          title={t("memory.models.all", { count: models.length })}
          note={t("memory.models.sizeNote", { dimensions: catalog?.dimensions })}
        >
          {shown.map(row)}
        </Group>
      ) : (
        <p className="py-6 text-center text-subhead text-ink-2">
          {t("models.noMatch", { query: query.trim() })}
        </p>
      )}

      <details className="space-y-3" open={typedFirst || undefined}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-4 text-footnote font-semibold text-ink-2 select-none hover:text-ink">
          {t("memory.models.typeOne")}
        </summary>
        <TypedModel initial={typedFirst ? current : ""} busy={busy} onSave={onPick} />
      </details>
    </div>
  );
}

function Group({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 id={id} className="px-4 text-footnote font-semibold text-ink-2">
        {title}
      </h3>
      <div role="radiogroup" aria-labelledby={id} className="card overflow-hidden">
        {children}
      </div>
      {note ? <p className="px-4 text-footnote text-pretty text-ink-2">{note}</p> : null}
    </section>
  );
}

/** One model with what it costs and how long a text it reads. */
function Choice({
  model,
  selected,
  saving,
  busy,
  onPick,
}: {
  model: EmbeddingModel;
  selected: boolean;
  saving: boolean;
  busy: boolean;
  onPick: () => void;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const factsId = useId();
  const facts = [
    model.price === null
      ? null
      : model.price === 0
        ? t("models.free")
        : t("memory.models.perMillion", { price: money.format(model.price) }),
    model.context === null
      ? null
      : t("memory.models.reads", { tokens: model.context.toLocaleString(i18n.language) }),
  ].filter((fact): fact is string => fact !== null);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-describedby={facts.length > 0 ? factsId : undefined}
      data-model-option
      disabled={busy}
      onClick={onPick}
      className="flex min-h-12 w-full items-center gap-2 py-2 pr-3 pl-4 text-left not-first:separator-t hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:cursor-default"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("min-w-0 truncate text-body", selected && "font-medium")}>
          {model.name}
        </span>
        {facts.length > 0 ? (
          <span id={factsId} className="truncate text-footnote text-ink-2 tabular-nums">
            {facts.join(" · ")}
          </span>
        ) : null}
      </span>
      <span className="grid size-6 shrink-0 place-items-center" aria-hidden>
        {saving ? (
          <Spinner className="size-4 text-ink-3" />
        ) : selected ? (
          <Check className="size-4.5 text-accent" strokeWidth={2.5} />
        ) : null}
      </span>
    </button>
  );
}

/** A model named by hand, for a service whose list Novogent cannot read or a model it leaves out. */
function TypedModel({
  initial,
  busy,
  onSave,
}: {
  initial: string;
  busy: boolean;
  onSave: (model: string) => void;
}) {
  const { t } = useTranslation();
  const [model, setModel] = useState(initial);
  const ready = model.trim().length > 0 && !busy;
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSave(model.trim());
      }}
    >
      <Field label={t("memory.models.model")} hint={t("memory.models.modelHint")}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={model}
            maxLength={256}
            onChange={(event) => setModel(event.target.value)}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      <Button variant="secondary" size="lg" type="submit" disabled={!ready} busy={busy}>
        {busy ? t("memory.models.saving") : t("memory.models.save")}
      </Button>
    </form>
  );
}
