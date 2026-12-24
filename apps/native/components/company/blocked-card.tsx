import type { Bot } from "@novogent/api/schemas/bots";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import { useAnswerCard, useBlockedLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Text } from "@novogent/ui-native/components/text";
import { RotateCw, Send } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { Folded } from "@/components/settings/server-parts";

export { useAnswerCard, useBlockedLine };

/** What a blocked card needs in its Bot's words, and the field and button that answer it. */
export function CardAnswer({
  card,
  bot,
}: {
  card: BlockedCard;
  bot: Pick<Bot, "name"> | undefined;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const answer = useAnswerCard(card.id, bot);
  const value = text.trim();
  const failed = card.kind === "failed";
  return (
    <View className="gap-3">
      {card.reason && failed ? (
        <Folded label={t("settings.hermesUpdate.hermesSays")} text={card.reason} />
      ) : card.reason ? (
        <View className="rounded-lg bg-fill-2 px-3 py-2">
          <Text size="subhead" selectable>
            {card.reason}
          </Text>
        </View>
      ) : null}
      <Field
        testID="card-answer"
        label={t("company.hub.card.answerLabel", { title: card.title })}
        placeholder={t(
          failed ? "company.hub.card.notePlaceholder" : "company.hub.card.placeholder",
        )}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
      />
      <Button
        testID="answer-card"
        variant="primary"
        icon={failed ? RotateCw : Send}
        busy={answer.isPending}
        disabled={!failed && value === ""}
        onPress={() => answer.mutate(value)}
      >
        {t(failed ? "company.hub.card.retry" : "company.hub.card.send")}
      </Button>
    </View>
  );
}
