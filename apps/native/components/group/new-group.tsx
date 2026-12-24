import { GROUP_MAX_MEMBERS, GROUP_NAME_MAX } from "@novogent/api/schemas/groups";
import { useNewGroup } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CircleAlert } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { back, go, swap } from "@/lib/go";

import { BotCheckRow } from "./bot-check-row";
import { FaceStack } from "./faces";
import { PeoplePicker } from "./people-picker";
import { ReadersChoice } from "./readers-choice";

/**
 * Making a conversation of several: pick 2 to 6 Bots, or one with another person, name it if you
 * like, and it opens. `bots` and `people` are picked at first; the rules are `useNewGroup`'s.
 */
export function NewGroup({
  bots,
  people: invited,
}: {
  bots: readonly string[];
  people: readonly string[];
}) {
  const { t } = useTranslation();
  const { groups, roster } = useShell();
  const machines = useBotMachines();
  const form = useNewGroup({
    roster,
    groups,
    machines,
    bots,
    invited,
    open: (made) =>
      swap(
        made.kind === "topic"
          ? `/bots/${made.botId}?topic=${encodeURIComponent(made.topic)}`
          : `/groups/${made.groupId}`,
      ),
  });
  const { choices, chosen, memberNames, name, busy } = form;
  const [first] = chosen;
  return (
    <Page title={t("groups.newTitle")} intro={t("groups.newIntro")} onBack={() => back("/")}>
      <View className="items-center gap-3">
        <View className="size-24 items-center justify-center">
          {!first ? (
            <View className="size-20 rounded-full border-2 border-dashed border-line-strong" />
          ) : chosen.length === 1 ? (
            <BotFace botId={first.id} hue={hueForBot(first)} size={56} />
          ) : (
            <FaceStack size={88} faces={chosen} />
          )}
        </View>
        <Text size="title" accessibilityLiveRegion="polite" className="text-center">
          {name.trim() || memberNames || t("groups.nobodyYet")}
        </Text>
      </View>

      {roster.status === "loading" && !choices.length ? (
        <ListSkeleton />
      ) : roster.status !== "ready" && !choices.length ? (
        <LoadError message={t("groups.loadBotsFailed")} onRetry={roster.retry} />
      ) : choices.length === 0 ? (
        <EmptyState
          title={t("groups.needBots")}
          action={
            roster.canMake ? (
              <Button onPress={() => go("/bots/new")}>{t("groups.needBotsAction")}</Button>
            ) : undefined
          }
        />
      ) : (
        <ListGroup
          title={`${t("groups.members")} · ${t("groups.picked", {
            count: form.count,
            max: GROUP_MAX_MEMBERS,
          })}`}
          footer={
            form.full ? t("groups.full", { max: GROUP_MAX_MEMBERS }) : t("groups.membersHint")
          }
        >
          {choices.map((choice) => (
            <BotCheckRow
              key={choice.bot.id}
              {...choice}
              busy={busy}
              onToggle={() => form.toggle(choice.bot)}
            />
          ))}
        </ListGroup>
      )}

      {form.count === 1 ? (
        <ReadersChoice
          choices={["people", "everyone"]}
          value={form.readers}
          onChange={form.setReaders}
          surface="ground"
          {...form.people}
        />
      ) : form.count > 1 ? (
        <PeoplePicker {...form.people} />
      ) : null}

      <Field
        testID="group-name"
        label={t("groups.nameLabel")}
        hint={t("groups.optional")}
        value={name}
        maxLength={GROUP_NAME_MAX}
        editable={!busy}
        onChangeText={form.setName}
        placeholder={memberNames || t("groups.namePlaceholder")}
        autoComplete="off"
      />

      {roster.status !== "ready" && roster.status !== "loading" && choices.length > 0 ? (
        <LoadError message={t("groups.loadBotsFailed")} onRetry={roster.retry} />
      ) : form.checkFailed ? (
        <Notice
          tone="warning"
          icon={CircleAlert}
          action={
            <Button size="sm" onPress={form.checkAgain}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("groups.checkFailed")}
        </Notice>
      ) : form.failure ? (
        <Notice tone="danger" icon={CircleAlert}>
          {form.failure}
        </Notice>
      ) : form.unavailable ? (
        <Notice icon={CircleAlert}>{t("groups.unavailable")}</Notice>
      ) : null}
      <Button
        testID="group-create"
        variant="primary"
        size="lg"
        disabled={form.blocked}
        busy={busy}
        onPress={() => void form.create()}
      >
        {form.action}
      </Button>
    </Page>
  );
}
