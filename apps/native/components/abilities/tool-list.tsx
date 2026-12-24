import type { ToolFamily } from "@novogent/api/schemas/abilities";
import { countOn, groupToolFamilies } from "@novogent/core";
import { useToolFamilies } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { View } from "react-native";

import { Fold } from "@/components/computer/fold";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { useBotModelSearch } from "@/components/settings/model-home";
import { go } from "@/lib/go";

import { Lines, NothingYet, Section } from "./section";
import { ToolSetupSheet } from "./tool-setup-sheet";

/** The Bot's tool families by group, each on or off, with their technical names in the details. */
export function ToolList({ botId, name }: { botId: string; name: string }) {
  const { t, i18n } = useTranslation();
  // The family whose setup sheet is open, kept while it closes so its exit still plays.
  const [setupFor, setSetupFor] = useState<{ family: string; tool: string } | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const settings = useBotModelSearch(botId);
  const { tools, words, pending, turn } = useToolFamilies(botId, name);
  const list = (items: string[]) =>
    new Intl.ListFormat(i18n.language, { type: "unit" }).format(items);

  return (
    <Section
      id="tools"
      title={t("abilities.tools.title")}
      count={
        tools.data && tools.data.length > 0
          ? t("abilities.on", { count: countOn(tools.data) })
          : null
      }
    >
      {tools.isPending ? (
        <ListSkeleton rows={5} />
      ) : tools.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(tools.error)}
          message={t("abilities.tools.loadFailed")}
          onRetry={() => void tools.refetch()}
        />
      ) : tools.data.length === 0 ? (
        <NothingYet>{t("abilities.tools.empty")}</NothingYet>
      ) : (
        <>
          {groupToolFamilies(tools.data).map(({ group, families }) => (
            <ListGroup key={group} title={t(`abilities.tools.groups.${group}`)}>
              {families.map((family) => (
                <ToolRow
                  key={family.name}
                  family={family}
                  settings={settings}
                  title={words.title(family)}
                  description={words.description(family)}
                  busy={pending.has(family.name)}
                  onToggle={(on) => turn(family, on)}
                  onSetUp={() => {
                    setSetupFor({ family: family.name, tool: words.title(family) });
                    setSetupOpen(true);
                  }}
                />
              ))}
            </ListGroup>
          ))}
          <View className="px-1">
            <Fold title={t("knowledge.details")}>
              <Lines
                lines={[
                  t("knowledge.freshStart", { name }),
                  ...tools.data.map((family) =>
                    t("abilities.tools.detail", {
                      tool: words.title(family),
                      toolset: family.name,
                      tools: list(family.tools),
                    }),
                  ),
                ]}
              />
            </Fold>
          </View>
        </>
      )}
      {setupFor ? (
        <ToolSetupSheet
          key={setupFor.family}
          botId={botId}
          name={name}
          family={setupFor.family}
          tool={setupFor.tool}
          open={setupOpen}
          onOpenChange={setSetupOpen}
        />
      ) : null}
    </Section>
  );
}

function ToolRow({
  settings,
  family,
  title,
  description,
  busy,
  onToggle,
  onSetUp,
}: {
  settings: ReturnType<typeof useBotModelSearch>;
  family: ToolFamily;
  title: string;
  description: string;
  busy: boolean;
  onToggle: (on: boolean) => void;
  onSetUp: () => void;
}) {
  const { t } = useTranslation();
  // Only an owner decides what a Bot can reach, whichever way the switch goes.
  const locked = !family.canTurnOn;
  const setsUp = !locked && !family.ready && (!family.setUpElsewhere || settings !== null);
  const models = settings?.home
    ? (`/settings/models?home=${encodeURIComponent(settings.home)}` as const)
    : "/settings/models";
  return (
    <View testID={`tool-${family.name}`} className="flex-row items-center gap-3 px-4 py-2.5">
      <View className="flex-1 gap-0.5">
        <Text size="subhead">{title}</Text>
        {description ? (
          <Text size="footnote" tone="ink-2">
            {description}
          </Text>
        ) : null}
        {locked || !family.ready ? (
          <Text size="footnote" tone={locked ? "ink-2" : "warning"}>
            {locked ? t("abilities.tools.ownerOnly") : t("abilities.tools.needsSetup")}
          </Text>
        ) : null}
        {setsUp ? (
          <View className="items-start pt-1.5">
            <Button
              testID={`tool-setup-${family.name}`}
              size="sm"
              accessibilityLabel={`${t(family.setUpElsewhere ? "abilities.tools.setUpInModels" : "abilities.tools.setUp")}, ${title}`}
              onPress={family.setUpElsewhere ? () => go(models) : onSetUp}
            >
              {t(family.setUpElsewhere ? "abilities.tools.setUpInModels" : "abilities.tools.setUp")}
            </Button>
          </View>
        ) : null}
      </View>
      <Switch
        testID={`tool-switch-${family.name}`}
        checked={family.on}
        label={title}
        disabled={locked}
        busy={busy}
        onCheckedChange={onToggle}
      />
    </View>
  );
}
