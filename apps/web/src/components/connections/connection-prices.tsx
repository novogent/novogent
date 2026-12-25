import type { ToolPrices } from "@novogent/api/schemas/tool-prices";
import { connectionName } from "@novogent/core";
import { useConnectionTools, useToolPriceForm, useToolPrices } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { useId, useState } from "react";

import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";

interface Priced {
  botId: string;
  name: string;
  connection: string;
}

/**
 * What one use of a connection's tools costs, as an owner says it, for a service that bills per
 * use. `chatLimit` offers Hermes's own stop inside one chat, which a plugin's connection has not.
 */
export function ConnectionPrices({
  canChange,
  chatLimit,
  ...of
}: Priced & { canChange: boolean; chatLimit: boolean }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const { data, rows, spent } = useToolPrices(of.botId, of.connection);
  if (!data || (rows.length === 0 && !canChange)) return null;
  if (editing)
    return (
      <PriceForm {...of} prices={data} chatLimit={chatLimit} onDone={() => setEditing(false)} />
    );
  return (
    <div className="mt-8" data-connection-prices>
      <ListGroup
        title={t("connections.prices.title")}
        footer={
          rows.length > 0
            ? t("connections.prices.spent", { cost: spent })
            : t("connections.prices.empty", { name: of.name })
        }
      >
        {rows.map(({ tool, price }) => (
          <Row
            key={tool}
            title={<span className="break-all">{tool}</span>}
            detail={<span className="tabular-nums">{price}</span>}
          />
        ))}
        {canChange ? (
          <ButtonRow
            id="connection-prices"
            title={
              <span className="text-accent">
                {t(rows.length > 0 ? "connections.prices.change" : "connections.prices.set")}
              </span>
            }
            onClick={() => setEditing(true)}
          />
        ) : null}
      </ListGroup>
    </div>
  );
}

function PriceForm({
  prices,
  chatLimit,
  onDone,
  ...of
}: Priced & { prices: ToolPrices; chatLimit: boolean; onDone: () => void }) {
  const { t } = useTranslation();
  const service = connectionName(of.connection);
  const { offer, problem } = useConnectionTools(of);
  const form = useToolPriceForm({ ...of, prices }, onDone);
  if (offer.isPending)
    return (
      <div className="mt-8">
        <ListSkeleton label={t("connections.tools.loading", { service })} rows={3} />
      </div>
    );
  if (problem !== null || !offer.data)
    return (
      <div className="mt-8">
        <LoadError
          message={problem ?? t("connections.detail.checkDown", { service })}
          onRetry={() => void offer.refetch()}
        />
      </div>
    );
  // A tool the service no longer offers keeps its price until somebody clears it.
  const tools = [
    ...new Set([
      ...offer.data.tools.map((tool) => tool.name),
      ...Object.keys(prices.values?.prices ?? {}),
    ]),
  ];
  return (
    <form
      noValidate
      data-price-form
      className="card mt-8 space-y-4 px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (form.ready) form.save();
      }}
    >
      <h3 className="font-heading text-body">{t("connections.prices.title")}</h3>
      <Segmented<"usd" | "credit">
        legend={t("connections.prices.unit", { service })}
        value={form.unit}
        onChange={form.setUnit}
        options={(["usd", "credit"] as const).map((unit) => ({
          value: unit,
          label: t(`connections.prices.${unit}`),
          name: t(`connections.prices.${unit}`),
        }))}
      />
      {form.unit === "credit" ? (
        <PriceField
          name="credit"
          label={t("connections.prices.creditUsd")}
          value={form.credit}
          error={form.creditError}
          onChange={form.setCredit}
        />
      ) : null}
      <div className="space-y-2">
        {tools.map((tool) => (
          <PriceField
            key={tool}
            name={`price-${tool}`}
            label={tool}
            spoken={t("connections.prices.each", { tool })}
            value={form.priceOf(tool)}
            error={form.errorOf(tool)}
            onChange={(text) => form.setPrice(tool, text)}
          />
        ))}
      </div>
      <p className="text-footnote text-pretty text-ink-2">{t("connections.prices.note")}</p>
      {chatLimit ? (
        <details className="rounded-xl bg-fill-1 px-4">
          <summary className="flex min-h-11 cursor-pointer items-center text-footnote font-semibold text-ink-2">
            {t("connections.prices.expert")}
          </summary>
          <div className="pb-4">
            <PriceField
              name="chat-limit"
              label={t("connections.prices.chatLimit")}
              note={t("connections.prices.chatLimitNote")}
              value={form.limit}
              error={form.limitError}
              onChange={form.setLimit}
              raised
            />
          </div>
        </details>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={!form.ready} busy={form.saving}>
          {t("connections.prices.save")}
        </Button>
        <Button variant="quiet" disabled={form.saving} onClick={onDone}>
          {t("connections.prices.cancel")}
        </Button>
      </div>
    </form>
  );
}

function PriceField({
  name,
  label,
  spoken,
  value,
  note,
  error,
  onChange,
  raised = false,
}: {
  name: string;
  label: string;
  /** The field's whole name, where the words beside it say too little by themselves. */
  spoken?: string;
  value: string;
  note?: string;
  error: string | null;
  onChange: (text: string) => void;
  /** On a grey field of its own, where the input is white. */
  raised?: boolean;
}) {
  const field = useId();
  const said = useId();
  const under = error ?? note;
  return (
    <div>
      <div className="flex items-center gap-3">
        <label htmlFor={field} className="min-w-0 flex-1 text-subhead break-words">
          {label}
        </label>
        <input
          id={field}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-label={spoken}
          aria-invalid={error ? true : undefined}
          aria-describedby={under ? said : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            "h-11 w-28 flex-none rounded-lg text-center text-body text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-focus-ring",
            raised ? "bg-elevated" : "bg-fill-1",
            error && "outline-2 outline-danger",
          )}
        />
      </div>
      {under ? (
        <p
          id={said}
          role={error ? "alert" : undefined}
          className={cn("mt-1 text-footnote text-pretty", error ? "text-danger" : "text-ink-2")}
        >
          {under}
        </p>
      ) : null}
    </div>
  );
}
