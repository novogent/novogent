import type { ToolService, ToolServiceField, ToolSetup } from "@novogent/api/schemas/abilities";
import { errorCode, serviceChoices, type PickableService } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";

import { SecretField, TextField } from "@/components/connections/fields";
import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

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
  const setup = useQuery({
    ...orpc.abilities.toolSetup.queryOptions({ input: { botId, name: family } }),
    meta: { ownErrorState: true },
  });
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
  const queryClient = useQueryClient();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const { choices, elsewhere, first } = serviceChoices(setup);
  const [picked, setPicked] = useState(first);
  const [values, setValues] = useState<Record<string, string>>({});
  const [turnOn, setTurnOn] = useState(!setup.on);
  const [waiting, setWaiting] = useState<string | null>(null);
  const service = choices.find((each) => each.name === picked);
  const list = (services: readonly ToolService[]) =>
    new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
      services.map((each) => each.name),
    );

  const save = useMutation(
    orpc.abilities.setUpTool.mutationOptions({
      onSuccess: (result, input) => {
        void queryClient.invalidateQueries({
          queryKey: orpc.abilities.tools.queryKey({ input: { botId } }),
        });
        void queryClient.invalidateQueries({
          queryKey: orpc.abilities.toolSetup.queryKey({ input: { botId, name: family } }),
        });
        setValues({});
        if (result.settingUp) {
          toast(t("abilities.tools.settingUp", { name, tool }));
          onDone();
        } else if (result.ready) {
          toast(t("abilities.setup.ready", { tool, name }));
          onDone();
        } else {
          setWaiting(input.service);
        }
      },
    }),
  );

  if (choices.length === 0)
    return (
      <p className="px-1 pb-1 text-subhead text-pretty text-ink-2">
        {elsewhere.length > 0
          ? t("abilities.setup.onlyElsewhere", { services: list(elsewhere) })
          : t("abilities.setup.none")}
      </p>
    );

  const typed = Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, value.trim()] as const)
      .filter(([key, value]) => value !== "" && service?.fields.some((field) => field.key === key)),
  );
  const changes = Object.keys(typed).length > 0 || !service?.chosen || (turnOn && !setup.on);
  const enough =
    service !== undefined &&
    (service.state !== "values" ||
      Object.keys(typed).length > 0 ||
      service.fields.some((field) => field.set));
  const problem = save.isError
    ? errorCode(save.error) === "BAD_REQUEST"
      ? t("abilities.setup.refused")
      : t("abilities.setup.failed")
    : null;

  return (
    <form
      className="space-y-5 pb-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!service || !owner || !enough || !changes) return;
        setWaiting(null);
        save.mutate({ botId, name: family, service: service.name, values: typed, turnOn });
      }}
    >
      <div className="space-y-2">
        <ServiceChoice
          choices={choices}
          picked={picked}
          onPick={(next) => {
            setPicked(next);
            setWaiting(null);
            save.reset();
          }}
        />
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
              value={values[field.key] ?? ""}
              onChange={(value) => setValues((all) => ({ ...all, [field.key]: value }))}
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
            checked={turnOn}
            label={t("abilities.setup.turnOn", { tool, name })}
            disabled={!owner}
            onCheckedChange={setTurnOn}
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
        {!owner && access.isSuccess ? (
          <p className="px-4 text-center text-footnote text-pretty text-ink-2">
            {t("abilities.setup.ownerOnly")}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          busy={save.isPending}
          disabled={!owner || !enough || !changes}
        >
          {save.isPending ? t("abilities.setup.saving") : t("abilities.setup.save")}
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
