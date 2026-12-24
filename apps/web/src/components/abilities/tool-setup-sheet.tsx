import type { ToolService, ToolServiceField, ToolSetup } from "@novogent/api/schemas/abilities";
import type { PickableService } from "@novogent/core";
import { useToolSetup, useToolSetupForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useId } from "react";

import { SecretField, TextField } from "@/components/connections/fields";
import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** From this many services the choice is a list; fewer sit side by side on a round track. */
const LIST_FROM = 6;

/**
 * Sets up the service a tool family calls: the person picks one of Hermes's services for it, types
 * what it needs (keys masked) and saves, which can turn the family on in the same step. Composed
 * from the voice sheet, the drawn way to pick a service and give it a key.
 */
export function ToolSetupSheet({
  botId,
  name,
  family,
  tool,
  open,
  onOpenChange,
}: {
  botId: string;
  /** The Bot's name. */
  name: string;
  /** The family's toolset key. */
  family: string;
  /** The family's title in the person's language. */
  tool: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("abilities.setup.title", { tool })}
      description={t("abilities.setup.description", { name })}
    >
      <SetupBody
        botId={botId}
        name={name}
        family={family}
        tool={tool}
        onDone={() => onOpenChange(false)}
      />
    </Sheet>
  );
}

function SetupBody({
  botId,
  name,
  family,
  tool,
  onDone,
}: {
  botId: string;
  name: string;
  family: string;
  tool: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const setup = useToolSetup(botId, family);
  if (setup.isPending) return <ListSkeleton label={t("common.loading")} rows={3} />;
  if (setup.isError)
    return (
      <LoadError
        botId={botId}
        message={t("abilities.setup.loadFailed")}
        retry={t("common.retry")}
        onRetry={() => void setup.refetch()}
      />
    );
  return (
    <SetupForm
      botId={botId}
      name={name}
      family={family}
      tool={tool}
      setup={setup.data}
      onDone={onDone}
    />
  );
}

function SetupForm({
  botId,
  name,
  family,
  tool,
  setup,
  onDone,
}: {
  botId: string;
  name: string;
  family: string;
  tool: string;
  setup: ToolSetup;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const form = useToolSetupForm({ botId, name, family, tool, setup, onDone });
  const { choices, elsewhere, picked, service, owner, waiting, problem } = form;
  const list = (services: readonly ToolService[]) =>
    new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
      services.map((each) => each.name),
    );

  if (choices.length === 0)
    return (
      <p className="px-1 pb-1 text-subhead text-pretty text-ink-2">
        {elsewhere.length > 0
          ? t("abilities.setup.onlyElsewhere", { services: list(elsewhere) })
          : t("abilities.setup.none")}
      </p>
    );

  return (
    <form
      className="space-y-5 pb-1"
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
    >
      <div className="space-y-2">
        <ServiceChoice choices={choices} picked={picked} onPick={form.pick} />
        {service ? (
          <div className="space-y-0.5 px-4 text-footnote text-pretty text-ink-2">
            {/* The round track cuts a long name short; here it is whole, with Hermes's line on it. */}
            {choices.length > 1 && choices.length < LIST_FROM ? (
              <p lang="en" className="font-medium text-ink">
                {service.name}
              </p>
            ) : null}
            {service.about ? <p lang="en">{service.about}</p> : null}
            <p>{t(`abilities.setup.state.${service.state}`)}</p>
          </div>
        ) : null}
      </div>

      {service && service.fields.length > 0 ? (
        <div className="space-y-4">
          {service.fields.map((field) => (
            <ServiceValue
              key={`${service.name}-${field.key}`}
              field={field}
              value={form.valueOf(field.key)}
              onChange={(value) => form.setValue(field.key, value)}
            />
          ))}
          {service.fields.some((field) => field.secret) ? (
            <p className="px-4 text-footnote text-pretty text-ink-2">
              {t("abilities.setup.privacy", { name })}
            </p>
          ) : null}
        </div>
      ) : null}

      {elsewhere.length > 0 ? (
        <p className="px-4 text-footnote text-pretty text-ink-3">
          {t("abilities.setup.elsewhere", { services: list(elsewhere) })}
        </p>
      ) : null}

      {setup.on ? null : (
        <div className="flex min-h-15 items-center gap-3 rounded-xl bg-fill-1 py-2 ps-4 pe-2">
          <span aria-hidden className="min-w-0 flex-1 text-subhead">
            {t("abilities.setup.turnOn", { tool, name })}
          </span>
          <Switch
            checked={form.turnOn}
            label={t("abilities.setup.turnOn", { tool, name })}
            disabled={!owner}
            onCheckedChange={form.setTurnOn}
          />
        </div>
      )}

      <div className="space-y-2.5">
        {waiting ? (
          <Notice role="status" tone="warning">
            {t("abilities.setup.stillNeeds", { service: waiting })}
          </Notice>
        ) : null}
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        {form.ownerOnly ? (
          <p className="px-4 text-center text-footnote text-pretty text-ink-2">
            {t("abilities.setup.ownerOnly")}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" busy={form.saving} disabled={!form.ready}>
          {form.saving ? t("abilities.setup.saving") : t("abilities.setup.save")}
        </Button>
      </div>
    </form>
  );
}

/** One service on its own, two to five side by side on a round track, more as a list. */
function ServiceChoice({
  choices,
  picked,
  onPick,
}: {
  choices: PickableService[];
  picked: string | null;
  onPick: (name: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  if (choices.length === 1)
    return (
      <p className="px-4 text-body font-medium">
        <span className="sr-only">{t("abilities.setup.service")}: </span>
        <span lang="en">{choices[0]?.name}</span>
      </p>
    );
  if (choices.length < LIST_FROM)
    return (
      <Segmented
        legend={t("abilities.setup.service")}
        value={picked ?? ""}
        options={choices.map((each) => ({ value: each.name, label: each.name, name: each.name }))}
        onChange={onPick}
      />
    );
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block px-4 text-footnote font-semibold text-ink-2">
        {t("abilities.setup.service")}
      </label>
      <Select
        id={id}
        value={picked}
        onValueChange={onPick}
        options={choices.map((each) => ({
          value: each.name,
          label: each.name,
          detail: t(`abilities.setup.state.${each.state}`),
        }))}
      />
    </div>
  );
}

/** One value a service reads: masked when it is a secret; a saved one shows only that it is saved. */
function ServiceValue({
  field,
  value,
  onChange,
}: {
  field: ToolServiceField;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const hint = (
    <>
      {field.set ? `${t("abilities.setup.savedNote")} ` : null}
      {field.url ? (
        <a
          href={field.url}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-ink underline underline-offset-2 hover:text-accent"
        >
          {t("abilities.setup.whereToGet")}
        </a>
      ) : null}
    </>
  );
  const props = {
    id: `tool-setup-${field.key}`,
    label: <span lang="en">{field.label}</span>,
    hint: field.set || field.url ? hint : undefined,
    value,
    onChange,
    placeholder: field.set
      ? t("abilities.setup.savedPlaceholder")
      : (field.placeholder ?? undefined),
    maxLength: 8192,
  };
  return field.secret ? (
    <SecretField {...props} />
  ) : (
    <TextField {...props} autoComplete="off" spellCheck={false} />
  );
}
