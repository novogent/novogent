import { BOT_NAME_MAX } from "@novogent/api/schemas/bots";
import { type BotDraft, botNameIssue } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";

import { Moment } from "./moment";
import { StepFrame } from "./step";

/** Asks the owner what the main Bot is called. Its own suggestion is filled in; Skip keeps it. */
export function NameStep({
  botId,
  draft,
  onName,
}: {
  botId: string;
  draft: BotDraft;
  onName: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(draft.name);
  const usable = botNameIssue(name) === null;
  const submit = () => {
    if (usable) onName(name.trim());
  };
  return (
    <StepFrame
      title={t("onboarding.name.title")}
      body={t("onboarding.name.body")}
      onSkip={() => onName(draft.name)}
      footer={
        <Button testID="continue" variant="primary" size="lg" disabled={!usable} onPress={submit}>
          {t("onboarding.look.continue")}
        </Button>
      }
    >
      <Moment delay={100} className="gap-6">
        <View className="items-center">
          <BotFace
            botId={botId}
            hue={draft.hue}
            size={96}
            state="idle"
            look={draft.avatar ?? undefined}
          />
        </View>
        <Field
          testID="bot-name"
          label={t("botEditor.name")}
          value={name}
          onChangeText={setName}
          onSubmitEditing={submit}
          maxLength={BOT_NAME_MAX}
          autoComplete="off"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
        />
      </Moment>
    </StepFrame>
  );
}
