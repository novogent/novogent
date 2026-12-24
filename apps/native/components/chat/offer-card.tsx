import { ANSWER_LENGTHS, ANSWER_TONES } from "@novogent/api/schemas/bots";
import { adviceSchema } from "@novogent/api/schemas/company";
import {
  OPEN_ANSWERS,
  type OfferAnswer,
  type SettingChoice,
} from "@novogent/api/schemas/settings-offers";
import { offeredSpend } from "@novogent/core";
import { useNumbers, useOfferRequest } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { SlidersHorizontal } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { SpendInput } from "@/components/company/spend-input";
import { AskDone, Rise, useAsker } from "@/components/for-you/ask-card";

import { Buttons } from "./ask-card";
import { RequestEndLine, RequestFrame } from "./request-card";

/** The chat's line for a person's answer to the settings a Bot offered. */
export function OfferAnswerLine({
  answer,
  by,
  dimmed,
}: {
  answer: OfferAnswer;
  by: string | undefined;
  dimmed: boolean;
}) {
  const { t } = useTranslation();
  return (
    <RequestEndLine
      request="offers"
      call={answer.call}
      outcome={answer.outcome}
      icon={SlidersHorizontal}
      dimmed={dimmed}
    >
      {t(`chat.wake.settings.${answer.outcome}`, {
        name: by ?? t("chat.wake.settings.someone"),
        count: answer.choices.length,
      })}
    </RequestEndLine>
  );
}

const LENGTHS = [OPEN_ANSWERS, ...ANSWER_LENGTHS] as const;
const TONES = [OPEN_ANSWERS, ...ANSWER_TONES] as const;

/**
 * The settings a Bot offers, where it offered them in its chat: each with its own control and the
 * Bot's suggestion chosen, applied together with one press and the person's own sign-in.
 */
export function OfferCard({
  botId,
  topic,
  callId,
}: {
  botId: string;
  topic: string | null;
  callId: string;
}) {
  const { t } = useTranslation();
  const asker = useAsker(botId, null);
  const offer = useOfferRequest({ botId, topic, callId });
  const { view, draft, choices } = offer;
  if (view.kind === "hidden") return null;
  if (view.kind !== "form")
    return (
      <Rise>
        <AskDone
          botId={botId}
          hue={asker.hue}
          title={t(`asks.offer.${view.kind}`)}
          line={t(`asks.offer.${view.kind}Line`, { name: asker.name })}
        />
      </Rise>
    );
  return (
    <RequestFrame
      botId={botId}
      asker={asker}
      label={t("asks.offer.title", { name: asker.name })}
      reason={view.reason}
    >
      <View className="gap-4">
        {view.suggested.map((suggested) => (
          <OfferedSetting
            key={suggested.setting}
            choice={draft.choices[suggested.setting] ?? suggested}
            current={view.current.find(({ setting }) => setting === suggested.setting)}
            spend={suggested.setting === "spendLimit" ? offeredSpend(suggested.value, draft) : ""}
            invalid={choices === null}
            onChange={offer.choose}
            onSpend={offer.spend}
          />
        ))}
      </View>
      {view.failed ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="mt-3">
          {t("asks.offer.failed")}
        </Text>
      ) : null}
      <Buttons>
        <Button
          testID="offer-decline"
          variant="quiet"
          disabled={offer.busy}
          onPress={offer.decline}
        >
          {t("asks.notNow")}
        </Button>
        <Button
          testID="offer-apply"
          variant="primary"
          busy={offer.busy}
          disabled={!choices}
          onPress={offer.apply}
        >
          {t("asks.offer.apply")}
        </Button>
      </Buttons>
    </RequestFrame>
  );
}

/** One setting: its name, the control its own page has for it, and what stands now. */
function OfferedSetting({
  choice,
  current,
  spend,
  invalid,
  onChange,
  onSpend,
}: {
  choice: SettingChoice;
  current: SettingChoice | undefined;
  spend: string;
  invalid: boolean;
  onChange: (choice: SettingChoice) => void;
  onSpend: (spend: string) => void;
}) {
  const { t } = useTranslation();
  const { cost } = useNumbers();
  const words = ({ setting, value }: SettingChoice): string => {
    switch (setting) {
      case "answerLength":
        return t(`botEditor.lengths.${value}`);
      case "answerTone":
        return t(`botEditor.tones.${value}`);
      case "advice":
        return t(`company.policy.advice.${value}`);
      case "spendLimit":
        return cost(value);
      case "holdSends":
        return t(value ? "asks.offer.on" : "asks.offer.off");
    }
  };
  const now =
    current && current.value !== choice.value
      ? t("asks.offer.now", { value: words(current) })
      : undefined;
  const row = (title: string, control: ReactNode, inline = false) => (
    <View
      testID={`offer-${choice.setting}`}
      className={inline ? "flex-row items-center justify-between gap-3" : "gap-2"}
    >
      <View className={inline ? "flex-1" : ""}>
        <Text size="subhead" strong>
          {title}
        </Text>
        {now ? (
          <Text size="footnote" tone="ink-2">
            {now}
          </Text>
        ) : null}
      </View>
      {control}
    </View>
  );
  switch (choice.setting) {
    case "answerLength":
      return row(
        t("botEditor.length"),
        <Segmented
          legend={t("botEditor.length")}
          value={choice.value}
          options={LENGTHS.map((value) => ({ value, label: t(`botEditor.lengths.${value}`) }))}
          onChange={(value) => onChange({ setting: "answerLength", value })}
        />,
      );
    case "answerTone":
      return row(
        t("botEditor.tone"),
        <Select
          testID="offer-tone"
          label={t("botEditor.tone")}
          value={choice.value}
          options={TONES.map((value) => ({ value, label: t(`botEditor.tones.${value}`) }))}
          onChange={(value) => onChange({ setting: "answerTone", value })}
        />,
      );
    case "advice":
      return row(
        t("company.policy.advice.question"),
        <Segmented
          legend={t("company.policy.advice.question")}
          value={choice.value}
          options={adviceSchema.options.map((value) => ({
            value,
            label: t(`company.policy.advice.${value}`),
          }))}
          onChange={(value) => onChange({ setting: "advice", value })}
        />,
      );
    case "spendLimit":
      return row(
        t("asks.offer.spendLimit"),
        <View className="gap-1">
          <SpendInput
            id="offer-spend"
            label={
              invalid
                ? `${t("asks.offer.spendLimit")}, ${t("company.policy.spend.invalid")}`
                : t("asks.offer.spendLimit")
            }
            value={spend}
            invalid={invalid}
            onChange={onSpend}
            full
          />
          {invalid ? (
            <Text size="footnote" tone="danger" accessibilityRole="alert">
              {t("company.policy.spend.invalid")}
            </Text>
          ) : null}
        </View>,
      );
    case "holdSends":
      return row(
        t("company.policy.sends.title"),
        <Switch
          checked={choice.value}
          label={t("company.policy.sends.title")}
          onCheckedChange={(value) => onChange({ setting: "holdSends", value })}
        />,
        true,
      );
  }
}
