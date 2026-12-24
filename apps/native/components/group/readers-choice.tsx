import type { Participant } from "@novogent/api/schemas/participant";
import { type Readers, useChooseReaders, useSharePeople, useTopic } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CircleAlert, Lock } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";
import { swap } from "@/lib/go";

import { LinePill } from "./line-pill";
import { PeoplePicker } from "./people-picker";

/** Who reads a new conversation with one Bot: a choice, and below it the people or what it means. */
export function ReadersChoice({
  choices,
  value,
  onChange,
  surface,
  disabled,
  ...picker
}: {
  choices: readonly Readers[];
  value: Readers;
  onChange: (value: Readers) => void;
  surface: "card" | "ground";
  people: readonly Participant[] | undefined;
  failed: boolean;
  onRetry: () => void;
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-3">
      {/* In a sheet its title asks this already. */}
      {surface === "ground" ? (
        <Text size="footnote" tone="ink-2" strong className="px-1">
          {t("groups.readers.legend")}
        </Text>
      ) : null}
      <Segmented<Readers>
        legend={t("groups.readers.legend")}
        value={value}
        onChange={(next) => {
          if (!disabled) onChange(next);
        }}
        surface={surface}
        options={choices.map((choice) => ({
          value: choice,
          label: t(`groups.readers.short.${choice}`),
        }))}
      />
      {value === "people" ? (
        <PeoplePicker {...picker} disabled={disabled} />
      ) : (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t(`groups.readers.note.${value}`)}
        </Text>
      )}
    </View>
  );
}

/**
 * Over the composer of a person's own topic nothing was said in yet: that they alone read it, and
 * the choice of other readers, which opens a new topic in its place (`useChooseReaders`).
 */
export function OwnTopicReaders({
  botId,
  topic,
  keep,
}: {
  botId: string;
  topic: string;
  keep: boolean;
}) {
  const { t } = useTranslation();
  const { may } = useBotRights(botId);
  const own = useTopic(botId, topic);
  const [open, setOpen] = useState(false);
  const people = useSharePeople(botId, may("share"));
  if (!own || own.audience || !people.length) return null;
  return (
    <>
      <LinePill
        testID="own-topic"
        icon={Lock}
        words={t("groups.readers.onlyYou")}
        onPress={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={t("groups.readers.title")}>
        <ReadersForm
          botId={botId}
          topic={topic}
          title={own.title}
          keep={keep}
          people={people}
          onClose={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}

function ReadersForm({
  botId,
  topic,
  title,
  keep,
  people,
  onClose,
}: {
  botId: string;
  topic: string;
  title: string | null;
  keep: boolean;
  people: readonly Participant[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const form = useChooseReaders({
    botId,
    topic,
    title,
    keep,
    people,
    open: (made) => swap(`/bots/${botId}?topic=${encodeURIComponent(made)}`),
    onClose,
  });
  return (
    <View className="gap-5 px-5 pt-1">
      <ReadersChoice
        choices={["me", "people", "everyone"]}
        value={form.readers}
        onChange={form.setReaders}
        surface="card"
        people={people}
        failed={false}
        onRetry={() => undefined}
        picked={form.picked}
        onToggle={form.toggle}
        disabled={form.busy}
      />
      {form.failure ? (
        <Notice tone="danger" icon={CircleAlert}>
          {form.failure}
        </Notice>
      ) : null}
      <Button
        testID="set-readers"
        variant="primary"
        size="lg"
        disabled={!form.ready}
        busy={form.busy}
        onPress={() => void form.start()}
      >
        {t(form.readers === "me" ? "groups.readers.keep" : "groups.createShared")}
      </Button>
    </View>
  );
}
