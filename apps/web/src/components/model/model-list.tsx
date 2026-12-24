import { useBotModelSearch } from "@/components/settings/model-home";
import type {
  ModelInfo,
  ModelOptions,
  ModelPick,
  ModelWarning,
} from "@novogent/api/schemas/models";
import {
  arrangeModels,
  MODEL_SEARCH_FROM,
  modelCount,
  pinKey,
  prettyModel,
  samePick,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, iconButtonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, Pin, Search } from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { useBackAt } from "@/components/settings/plan-line";
import { EmptyState } from "@/components/states";
import { changeCached } from "@novogent/core/queries";
import { client, orpc } from "@/utils/orpc";

/** A choice above every model, such as Automatic or "Same as Ada". */
export interface LeadChoice {
  label: string;
  hint?: string;
  selected: boolean;
  busy: boolean;
  onPick: () => void;
}

/** Hermes asked before a model, for these reasons; nothing changed until the person agrees. */
export function ModelWarnings({
  model,
  warnings,
  busy,
  onConfirm,
}: {
  model: string;
  warnings: readonly ModelWarning[];
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const name = { model: prettyModel(model) };
  return (
    <div role="alert" className="rounded-xl bg-warning-soft p-4">
      <div className="space-y-2">
        {warnings.map((warning, index) =>
          warning.kind === "other" ? (
            <div key={index}>
              <p className="text-subhead">{t("models.warned")}</p>
              {/* Hermes's own text, which it writes in English only. */}
              <p lang="en" dir="ltr" className="mt-1 text-footnote whitespace-pre-line">
                {warning.message}
              </p>
            </div>
          ) : (
            <p key={index} className="text-subhead">
              {warning.kind === "cost" ? t("models.costly", name) : t("models.trains")}
            </p>
          ),
        )}
      </div>
      <Button variant="primary" busy={busy} onClick={onConfirm} className="mt-3">
        {t("models.costlyConfirm", name)}
      </Button>
    </div>
  );
}

/** Dollars as the reader's language writes them, to three significant digits ("$0.075", "$15"). */
export function useMoney(): Intl.NumberFormat {
  const { i18n } = useTranslation();
  return useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: "currency",
        currency: "USD",
        maximumSignificantDigits: 3,
      }),
    [i18n.language],
  );
}

function usePrice() {
  const { t } = useTranslation();
  const money = useMoney();
  return (price: NonNullable<ModelInfo["price"]>) =>
    price.input === 0 && price.output === 0
      ? t("models.free")
      : t("models.price", { input: money.format(price.input), output: money.format(price.output) });
}

/**
 * Moves focus between the `data-model-option` buttons inside the handler's element with the arrow
 * keys, from the search field down into the list as well.
 */
export function moveBetweenModels(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const items = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "[data-model-option]:not(:disabled)",
    ),
  ];
  const at = items.findIndex((item) => item === document.activeElement);
  const fromSearch = event.target instanceof HTMLInputElement && event.target.type === "search";
  if (items.length === 0 || (at === -1 && !fromSearch)) return;
  event.preventDefault();
  const step = event.key === "ArrowDown" ? 1 : -1;
  const next = at === -1 ? 0 : Math.min(items.length - 1, Math.max(0, at + step));
  items[next]?.focus();
}

/** The search field above a long model list, kept in view while the list scrolls under it. */
export function ModelSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (query: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="sticky top-0 z-10 -mx-1 -mt-1 bg-elevated px-1 pt-1 pb-1">
      <label className="relative block">
        <span className="sr-only">{t("models.search")}</span>
        <Search
          className="pointer-events-none absolute top-1/2 start-4 size-4.5 -translate-y-1/2 text-ink-3"
          strokeWidth={2.25}
          aria-hidden
        />
        <Input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t("models.search")}
          className="ps-11"
        />
      </label>
    </div>
  );
}

/**
 * The connected services' models to pick one from: pinned models first, then each service, with
 * the shortlist Hermes features for a service of many makers' models; each model with its price
 * and any limit it rests at. The arrow keys move between models. Pins belong to the installation
 * and change here for every list.
 */
export function ModelList({
  botId,
  options,
  current,
  saving,
  onPick,
  lead,
  exclude,
  initialQuery = "",
}: {
  /** The Bot whose model options these are, so a pin updates its cached list. */
  botId: string;
  options: Pick<ModelOptions, "groups" | "pins">;
  current: ModelPick | null;
  /** The model being saved (`pinKey`), "lead" for the lead choice, or null. */
  saving: string | null;
  onPick: (pick: ModelPick) => void;
  lead?: LeadChoice;
  exclude?: readonly ModelPick[];
  initialQuery?: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const settings = useBotModelSearch(botId);
  const describe = usePrice();
  const backAt = useBackAt();
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const key = orpc.models.options.queryKey({ input: { botId } });

  const pin = async (pick: ModelPick, pinned: boolean) => {
    const k = pinKey(pick);
    const before =
      (
        await changeCached<ModelOptions>(queryClient, key, (data) => ({
          ...data,
          pins: [...data.pins.filter((p) => p !== k), ...(pinned ? [k] : [])],
        }))
      )?.pins ?? options.pins;
    try {
      const { pins } = await client.models.pin({ botId, ...pick, pinned });
      queryClient.setQueryData<ModelOptions>(key, (data) => (data ? { ...data, pins } : data));
      void queryClient.invalidateQueries({ queryKey: orpc.models.options.key() });
    } catch {
      queryClient.setQueryData<ModelOptions>(key, (data) =>
        data ? { ...data, pins: before } : data,
      );
      toast.error(
        t(pinned ? "models.pinFailed" : "models.unpinFailed", { model: prettyModel(pick.model) }),
      );
    }
  };

  const owner = access.data?.superadmin === true && settings !== null;
  const count = modelCount(options.groups);
  if (count === 0) {
    return (
      <EmptyState
        quiet
        title={t("models.none")}
        action={
          owner ? (
            <Link to="/settings/models" search={settings} className={buttonVariants()}>
              {t("models.connect")}
            </Link>
          ) : undefined
        }
      >
        {t(owner ? "models.nonePointer" : "models.noneMember")}
      </EmptyState>
    );
  }

  const list = arrangeModels(options.groups, options.pins, { query, open, keep: current, exclude });
  const busy = saving !== null;
  // A service whose sign-in expired lists only the Bot's own model, which nothing can switch to.
  const expired = new Set(options.groups.filter((g) => g.signInExpired).map((g) => g.service));
  const priced = [...list.pinned, ...list.groups.flatMap((g) => g.models)].some(
    (m) => m.price !== null && (m.price.input > 0 || m.price.output > 0),
  );

  const row = (model: ModelInfo, service: string, serviceName?: string) => {
    const pick = { service, model: model.id };
    const k = pinKey(pick);
    const pinned = options.pins.includes(k);
    const selected = samePick(current, pick);
    const name = prettyModel(model.id);
    const facts = [
      model.price ? describe(model.price) : null,
      model.restingUntil ? t("accounts.plan.resting", { time: backAt(model.restingUntil) }) : null,
    ].filter((fact): fact is string => fact !== null);
    const factsId = `model-facts-${k}`;
    return (
      <div key={k} className="flex min-h-12 items-center not-first:separator-t">
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          aria-label={serviceName ? `${name}, ${serviceName}` : name}
          aria-describedby={facts.length > 0 ? factsId : undefined}
          data-model-option
          disabled={busy || expired.has(service)}
          onClick={() => onPick(pick)}
          className="flex min-h-12 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2 pe-2 ps-4 text-start hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:cursor-default"
        >
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={cn("min-w-0 truncate text-body", selected && "font-medium")}>
              {name}
            </span>
            {serviceName ? (
              <span className="shrink-0 text-footnote text-ink-2">{serviceName}</span>
            ) : null}
          </span>
          {facts.length > 0 ? (
            <span
              id={factsId}
              className={cn(
                "truncate text-footnote tabular-nums",
                model.restingUntil ? "text-warning" : "text-ink-2",
              )}
            >
              {facts.join(" · ")}
            </span>
          ) : null}
        </button>
        <span className="grid size-6 shrink-0 place-items-center" aria-hidden>
          {saving === k ? (
            <Spinner className="size-4 text-ink-3" />
          ) : selected ? (
            <Check className="size-4.5 text-accent" strokeWidth={2.5} />
          ) : null}
        </span>
        <button
          type="button"
          onClick={() => void pin(pick, !pinned)}
          aria-label={t(pinned ? "models.unpin" : "models.pin", { model: name })}
          title={t(pinned ? "models.unpinHint" : "models.pinHint")}
          aria-pressed={pinned}
          className={cn(iconButtonVariants({ size: "md" }), "me-1 text-ink-3")}
        >
          <Pin className={cn("rotate-45", pinned && "fill-current text-accent")} strokeWidth={2} />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6" onKeyDown={moveBetweenModels}>
      {count > MODEL_SEARCH_FROM || initialQuery ? (
        <ModelSearch value={query} onChange={setQuery} />
      ) : null}

      {lead && query.trim() === "" ? (
        <div role="radiogroup" aria-label={lead.label} className="card overflow-hidden">
          <button
            type="button"
            role="radio"
            aria-checked={lead.selected}
            data-model-option
            disabled={busy}
            onClick={lead.onPick}
            className="flex min-h-12 w-full items-center gap-2 py-2 pe-3 ps-4 text-start hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:cursor-default"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn("truncate text-body", lead.selected && "font-medium")}>
                {lead.label}
              </span>
              {lead.hint ? <span className="text-footnote text-ink-2">{lead.hint}</span> : null}
            </span>
            <span className="grid size-6 shrink-0 place-items-center" aria-hidden>
              {lead.busy ? (
                <Spinner className="size-4 text-ink-3" />
              ) : lead.selected ? (
                <Check className="size-4.5 text-accent" strokeWidth={2.5} />
              ) : null}
            </span>
          </button>
        </div>
      ) : null}

      {list.pinned.length === 0 && list.groups.length === 0 ? (
        <p className="py-6 text-center text-subhead text-ink-2">
          {t("models.noMatch", { query: query.trim() })}
        </p>
      ) : null}

      {list.pinned.length > 0 ? (
        <section>
          <h3 id="models-pinned" className="mb-2 px-4 text-footnote font-semibold text-ink-2">
            {t("models.pinned")}
          </h3>
          <div role="radiogroup" aria-labelledby="models-pinned" className="card overflow-hidden">
            {list.pinned.map((model) =>
              row(model, model.service, list.mixed ? model.serviceName : undefined),
            )}
          </div>
        </section>
      ) : null}

      {list.groups.map((group) => {
        const opened = open.has(group.service);
        const headingId = `models-${group.service}`;
        return (
          <section key={group.service}>
            <h3
              id={headingId}
              className="mb-2 flex items-baseline gap-2 px-4 text-footnote font-semibold text-ink-2"
            >
              <span className="min-w-0 truncate">{group.name}</span>
              {group.signInExpired ? (
                <span className="shrink-0 font-normal text-warning">
                  {t("accounts.expired.rowAnonymous")}
                </span>
              ) : group.restingUntil ? (
                <span className="shrink-0 font-normal text-warning">
                  {t("accounts.plan.resting", { time: backAt(group.restingUntil) })}
                </span>
              ) : null}
            </h3>
            <div className="card overflow-hidden">
              <div role="radiogroup" aria-labelledby={headingId}>
                {group.models.map((model) => row(model, group.service))}
              </div>
              {group.signInExpired && owner ? (
                <Link
                  to="/settings/models"
                  search={{ ...settings, service: group.service }}
                  className="flex min-h-12 w-full items-center px-4 text-body text-accent not-first:separator-t hover:bg-fill-2 focus-visible:-outline-offset-2"
                >
                  {t("accounts.expired.action")}
                </Link>
              ) : null}
              {group.hidden > 0 || (opened && query.trim() === "") ? (
                <button
                  type="button"
                  aria-expanded={opened}
                  onClick={() =>
                    setOpen((was) => {
                      const next = new Set(was);
                      if (opened) next.delete(group.service);
                      else next.add(group.service);
                      return next;
                    })
                  }
                  className="flex min-h-12 w-full items-center gap-2 px-4 text-start text-body text-accent not-first:separator-t hover:bg-fill-2 focus-visible:-outline-offset-2"
                >
                  <span className="flex-1">
                    {opened ? t("models.showFewer") : t("models.showMore", { count: group.hidden })}
                  </span>
                  <ChevronDown
                    className={cn("size-4.5 shrink-0", opened && "rotate-180")}
                    strokeWidth={2.25}
                    aria-hidden
                  />
                </button>
              ) : null}
            </div>
          </section>
        );
      })}

      {priced ? <p className="px-4 text-footnote text-ink-3">{t("models.priceNote")}</p> : null}
    </div>
  );
}
