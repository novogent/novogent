import type { ToolService, ToolServiceField, ToolSetup } from "@novogent/api/schemas/abilities";
import type { PickableService } from "@novogent/core";
import { useToolSetup, useToolSetupForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Row } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { ExternalLink, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { SecretField, TextField } from "@/components/connections/fields";
import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

/** From this many services the choice is a list: a phone's round track holds three of their names. */
const LIST_FROM = 4;

/**
 * Sets up the service a tool family calls: the person picks one of Hermes's services for it, types
 * what it needs (keys masked) and saves, which can turn the family on in the same step.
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
      onClose={() => onOpenChange(false)}
      title={t("abilities.setup.title", { tool })}
    >
      <View className="gap-5 px-5 pt-1">
        <Text size="subhead" tone="ink-2">
          {t("abilities.setup.description", { name })}
        </Text>
        <SetupBody
          botId={botId}
          name={name}
          family={family}
          tool={tool}
          onDone={() => onOpenChange(false)}
        />
      </View>
    </Sheet>
  );
}

interface SetupProps {
  botId: string;
  name: string;
  family: string;
  tool: string;
  onDone: () => void;
}

function SetupBody(props: SetupProps) {
  const { t } = useTranslation();
  const setup = useToolSetup(props.botId, props.family);
  if (setup.isPending) return <ListSkeleton rows={3} />;
  if (setup.isError)
    return (
      <LoadError message={t("abilities.setup.loadFailed")} onRetry={() => void setup.refetch()} />
    );
  return <SetupForm {...props} setup={setup.data} />;
}

function SetupForm({
  botId,
  name,
  family,
  tool,
  setup,
  onDone,
}: SetupProps & { setup: ToolSetup }) {
  const { t, i18n } = useTranslation();
  const form = useToolSetupForm({ botId, name, family, tool, setup, onDone });
  const { choices, elsewhere, picked, service, owner, waiting, problem } = form;
  const list = (services: readonly ToolService[]) =>
    new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
      services.map((each) => each.name),
    );

  if (choices.length === 0)
    return (
      <Text size="subhead" tone="ink-2">
        {elsewhere.length > 0
          ? t("abilities.setup.onlyElsewhere", { services: list(elsewhere) })
          : t("abilities.setup.none")}
      </Text>
    );

  return (
    <>
      <View className="gap-2">
        <ServiceChoice choices={choices} picked={picked} onPick={form.pick} />
        {service ? (
          <View className="gap-0.5 px-1">
            {service.about ? (
              <Text size="footnote" tone="ink-2" accessibilityLanguage="en">
                {service.about}
              </Text>
            ) : null}
            <Text size="footnote" tone="ink-2">
              {t(`abilities.setup.state.${service.state}`)}
            </Text>
          </View>
        ) : null}
      </View>

      {service?.fields.map((field) => (
        <ServiceValue
          key={`${service.name}-${field.key}`}
          field={field}
          value={form.valueOf(field.key)}
          onChange={(value) => form.setValue(field.key, value)}
        />
      ))}
      {service?.fields.some((field) => field.secret) ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("abilities.setup.privacy", { name })}
        </Text>
      ) : null}

      {elsewhere.length > 0 ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("abilities.setup.elsewhere", { services: list(elsewhere) })}
        </Text>
      ) : null}

      {setup.on ? null : (
        <View className="rounded-xl bg-fill-1">
          <Row
            title={t("abilities.setup.turnOn", { tool, name })}
            trailing={
              <Switch
                testID="tool-setup-on"
                checked={form.turnOn}
                label={t("abilities.setup.turnOn", { tool, name })}
                disabled={!owner}
                onCheckedChange={form.setTurnOn}
              />
            }
          />
        </View>
      )}

      <View className="gap-2.5">
        {waiting ? (
          <Notice tone="warning" icon={TriangleAlert}>
            {t("abilities.setup.stillNeeds", { service: waiting })}
          </Notice>
        ) : null}
        {problem ? (
          <Notice tone="danger" icon={TriangleAlert}>
            {problem}
          </Notice>
        ) : null}
        {form.ownerOnly ? (
          <Text size="footnote" tone="ink-2" className="text-center">
            {t("abilities.setup.ownerOnly")}
          </Text>
        ) : null}
        <Button
          testID="tool-setup-save"
          variant="primary"
          size="lg"
          busy={form.saving}
          disabled={!form.ready}
          onPress={form.save}
        >
          {form.saving ? t("abilities.setup.saving") : t("abilities.setup.save")}
        </Button>
      </View>
    </>
  );
}

/** One service on its own, two or three side by side on a round track, more as a list. */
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
  const label = t("abilities.setup.service");
  if (choices.length === 1)
    return (
      <Text strong accessibilityLabel={`${label}, ${choices[0]?.name}`} className="px-1">
        {choices[0]?.name}
      </Text>
    );
  if (choices.length < LIST_FROM)
    return (
      <Segmented
        legend={label}
        value={picked ?? ""}
        options={choices.map((each) => ({ value: each.name, label: each.name }))}
        onChange={onPick}
      />
    );
  return (
    <Select
      testID="tool-setup-service"
      label={label}
      value={picked}
      onChange={onPick}
      options={choices.map((each) => ({
        value: each.name,
        label: each.name,
        detail: t(`abilities.setup.state.${each.state}`),
      }))}
    />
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
  const { workspace } = useSession();
  const { url } = field;
  const props = {
    id: `tool-setup-${field.key}`,
    label: field.label,
    hint: field.set ? t("abilities.setup.savedNote") : undefined,
    value,
    onChange,
    placeholder: field.set
      ? t("abilities.setup.savedPlaceholder")
      : (field.placeholder ?? undefined),
    maxLength: 8192,
  };
  return (
    <View className="gap-2">
      {field.secret ? <SecretField {...props} /> : <TextField {...props} autoComplete="off" />}
      {url ? (
        <View className="items-start">
          <Button
            size="sm"
            icon={ExternalLink}
            accessibilityRole="link"
            accessibilityLabel={`${t("abilities.setup.whereToGet")}, ${field.label}`}
            onPress={() => void openLink(url, workspace.origin)}
          >
            {t("abilities.setup.whereToGet")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
