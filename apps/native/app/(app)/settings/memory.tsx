import type { MemoryServiceStatus } from "@novogent/api/schemas/memory";
import {
  useAccessStatus,
  useApi,
  useLatestChangeText,
  useMemoryHoldings,
  useMemoryHostState,
  useMemoryService,
  useMemorySettings,
  useMemoryTurnOn,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState, Loaded } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Brain, ChevronDown, ChevronUp, Link2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { TextInput } from "@/components/backups/places";
import { ChoiceList } from "@/components/choice-list";
import { useBotNames } from "@/components/company/rule-change";
import { LearnedFacts } from "@/components/memory/learned-facts";
import { LinkedSpaces } from "@/components/memory/linked-spaces";
import { MemoryHost } from "@/components/memory/memory-host";
import { MemoryModels, ModelConnection } from "@/components/memory/memory-models";
import { useKeptNote } from "@/components/memory/turning-on";
import { useRosterWords } from "@/components/roster/words";
import { AccessUnread } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

/**
 * The company's memory (ADR-026): an owner picks its models, has Novogent set Honcho up or connects
 * one the company runs, sets how it is used and turns it off; everyone sees what Bots remember
 * about them.
 */
export default function MemoryScreen() {
  const { t } = useTranslation();
  const service = useMemoryService();
  const { owner, unread, retry } = useAccessStatus();
  const { person } = useSession();
  return (
    <SettingsPage title={t("memory.setup.title")} intro={t("memory.setup.intro")}>
      <Loaded query={service} failed={t("memory.learned.loadFailed")}>
        {(data) =>
          data.on ? (
            <>
              <MemoryOn data={data} owner={owner} />
              {owner ? (
                <>
                  <MemoryModels />
                  <OutsideConnection saved={data} />
                  <LinkedSpaces />
                </>
              ) : null}
              {unread ? <AccessUnread retry={retry} /> : null}
              <LearnedFacts
                memory={`person:${person.id}`}
                kind="person"
                heading={t("memory.learned.title.you")}
              />
            </>
          ) : owner ? (
            <>
              <View className="gap-1 px-1">
                <Text strong>{t("memory.setup.off")}</Text>
                <Text size="subhead" tone="ink-2">
                  {t("memory.setup.offBody")}
                </Text>
                <Text size="subhead" tone="ink-2">
                  {t("memory.setup.offSteps")}
                </Text>
              </View>
              <MemoryModels />
              <MemoryHost />
              <OwnHoncho saved={data} />
            </>
          ) : unread ? (
            <AccessUnread retry={retry} />
          ) : (
            <EmptyState title={t("memory.setup.offNotAdmin")} />
          )
        }
      </Loaded>
    </SettingsPage>
  );
}

const Aside = ({ children }: { children: string }) => (
  <Text size="footnote" tone="ink-2" className="px-1">
    {children}
  </Text>
);

/**
 * Memory on a Honcho the company runs itself. Open from the start where Novogent cannot run Honcho,
 * or when memory was on with such a Honcho before.
 */
function OwnHoncho({ saved }: { saved: MemoryServiceStatus }) {
  const { t } = useTranslation();
  const { ownFirst } = useMemoryHostState(saved);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? ownFirst;
  return (
    <View className="gap-5">
      <Pressable
        testID="memory-own-honcho"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setChosen(!open)}
        className="min-h-11 flex-row items-center gap-2 px-1"
      >
        <Text size="footnote" tone="ink-2" strong className="flex-1">
          {t("memory.setup.ownHoncho")}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} size={16} tone="ink-3" />
      </Pressable>
      {open ? (
        <>
          <ModelConnection />
          <TurnOn saved={saved} />
        </>
      ) : null}
    </View>
  );
}

/** The model address and key for a Honcho Novogent did not set up on the server's computer. */
function OutsideConnection({ saved }: { saved: MemoryServiceStatus }) {
  return useMemoryHostState(saved).outside ? <ModelConnection /> : null;
}

function MemoryOn({ data, owner }: { data: MemoryServiceStatus; owner: boolean }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const settings = useMemorySettings(data, useKeptNote());
  const { recall, teamLearning, turningOff } = settings;
  const keeper = data.memoryBot;
  return (
    <>
      <ListGroup>
        <Row
          testID="memory-status"
          leading={<Tile icon={Brain} />}
          title={t("memory.setup.on")}
          subtitle={settings.since}
        />
        {owner && data.url ? (
          <Row
            leading={<Tile icon={Link2} />}
            title={t("memory.setup.address")}
            subtitle={data.url}
          />
        ) : null}
        {keeper ? (
          <Row
            leading={<Tile icon={Brain} />}
            title={t("memory.setup.keeper")}
            subtitle={t("memory.setup.keeperBody", { name: botName(keeper) })}
            opens
            onPress={() => go(`/bots/${keeper}`)}
          />
        ) : null}
      </ListGroup>
      <Holdings />
      {owner ? (
        <>
          <View testID="memory-recall" className="gap-2">
            <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
              {t("memory.setup.recall")}
            </Text>
            <Segmented
              legend={t("memory.setup.recall")}
              value={recall.value}
              onChange={recall.set}
              options={recall.options}
            />
            <Aside>{t("memory.setup.recallNote")}</Aside>
          </View>
          <View testID="memory-team-learning" className="gap-2">
            <ChoiceList
              legend={t("memory.setup.teamLearning")}
              value={teamLearning.value}
              onChange={teamLearning.set}
              options={teamLearning.options}
            />
            <Aside>{t("memory.setup.teamLearningNote")}</Aside>
          </View>
          <View className="gap-2">
            <Button
              testID="memory-turn-off"
              variant="quietDanger"
              size="lg"
              busy={turningOff}
              onPress={settings.turnOff}
            >
              {t(turningOff ? "memory.setup.turningOff" : "memory.setup.turnOff")}
            </Button>
            <Aside>{t("memory.setup.turnOffNote")}</Aside>
          </View>
        </>
      ) : null}
    </>
  );
}

/** What memory holds for the company, its teams, its people and its Bots, and today's changes. */
function Holdings() {
  const { t } = useTranslation();
  const { summary, failed, tally, today } = useMemoryHoldings();
  const latest = useLatestChangeText(useBotNames());
  const words = useRosterWords();
  return (
    <Loaded query={summary} failed={failed} rows={4}>
      {({ notes, changes }) => (
        <>
          <ListGroup title={t("memory.setup.holds.title")}>
            <Row
              title={t("memory.setup.holds.company")}
              detail={t("memory.setup.holds.notes", { count: notes.company })}
              opens
              onPress={() => go("/company/memory")}
            />
            <Row
              title={t("memory.setup.holds.teams")}
              detail={tally("teamCount", notes.teams)}
              opens
              onPress={() => go("/company/memory")}
            />
            <Row
              title={t("memory.setup.holds.people")}
              detail={tally("personCount", notes.people)}
            />
            <Row
              title={t("memory.setup.holds.bots")}
              detail={tally("botCount", notes.bots)}
              opens
              onPress={() => go("/bots")}
            />
          </ListGroup>
          <ListGroup title={t("memory.setup.changes.title")}>
            <Row
              title={today(changes.today)}
              subtitle={
                changes.latest
                  ? `${latest(changes.latest)} · ${words.time(changes.latest.at, Date.now())}`
                  : undefined
              }
            />
          </ListGroup>
        </>
      )}
    </Loaded>
  );
}

function TurnOn({ saved }: { saved: MemoryServiceStatus }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const form = useMemoryTurnOn(saved, {
    keptNote: useKeptNote(),
    turnedOn: () =>
      tell({
        tone: "success",
        text: `${t("memory.setup.turnedOn")}\n${t("memory.setup.turnedOnBody")}`,
      }),
  });
  const { fields, set } = form;
  return (
    <View testID="memory-turn-on" className="gap-5">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("memory.setup.connect")}
      </Text>
      <TextInput
        label={t("memory.setup.address")}
        hint={t("memory.setup.addressHint")}
        error={form.addressProblem}
        inputMode="url"
        value={fields.url}
        maxLength={500}
        onChangeText={(value) => set("url", value)}
      />
      <TextInput
        label={t("memory.setup.companyWorkspace")}
        hint={t("memory.setup.companyWorkspaceHint")}
        error={form.workspaceProblem}
        value={fields.companyWorkspace}
        maxLength={500}
        onChangeText={(value) => set("companyWorkspace", value)}
      />
      <TextInput
        label={t("memory.setup.companyKey")}
        hint={form.companyKeyHint}
        error={form.keyProblem}
        secureTextEntry
        value={fields.companyKey}
        maxLength={4000}
        onChangeText={(value) => set("companyKey", value)}
      />
      <TextInput
        label={t("memory.setup.privateWorkspace")}
        hint={t("memory.setup.privateWorkspaceHint")}
        value={fields.privateWorkspace}
        maxLength={500}
        onChangeText={(value) => set("privateWorkspace", value)}
      />
      <TextInput
        label={t("memory.setup.privateKey")}
        hint={form.privateKeyHint}
        error={form.keyProblem}
        secureTextEntry
        value={fields.privateKey}
        maxLength={4000}
        onChangeText={(value) => set("privateKey", value)}
      />
      {form.failure ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {form.failure}
        </Text>
      ) : null}
      <Button
        testID="memory-turn-on-go"
        variant="primary"
        size="lg"
        disabled={!form.ready}
        busy={form.busy}
        onPress={form.submit}
      >
        {t(form.busy ? "memory.setup.turningOn" : "memory.setup.turnOn")}
      </Button>
    </View>
  );
}
