import type { SecretAnswer } from "@novogent/api/schemas/chat";
import { useSecretRequest } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Text } from "@novogent/ui-native/components/text";
import { KeyRound } from "lucide-react-native";
import { View } from "react-native";

import { AskDone, Rise, useAsker } from "@/components/for-you/ask-card";

import { Buttons, SECRET_INPUT } from "./ask-card";
import { RequestEndLine, RequestFrame } from "./request-card";

/**
 * The chat's line for a person's answer to a Bot's request for a secret: who gave what, and whether
 * the action took it.
 */
export function SecretAnswerLine({
  answer,
  by,
  dimmed,
}: {
  answer: SecretAnswer;
  by: string | undefined;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <RequestEndLine
      request="secrets"
      call={answer.call}
      outcome={answer.outcome}
      icon={KeyRound}
      dimmed={dimmed}
    >
      {t(`chat.wake.secret.${answer.outcome}`, {
        name: by ?? t("chat.wake.secret.someone"),
        labels: joinList(answer.labels, i18n.language),
      })}
    </RequestEndLine>
  );
}

/**
 * A Bot's request for a secret, where it asked in its chat: the card of a value only the person
 * has, with a masked field for each value. What is typed stays in this card until it is sent, goes
 * to the server with the person's own sign-in and is then dropped; the Bot hears only how it went.
 */
export function SecretCard({
  botId,
  topic,
  callId,
}: {
  botId: string;
  topic: string | null;
  callId: string;
}) {
  const { t, i18n } = useTranslation();
  const asker = useAsker(botId, null);
  const request = useSecretRequest({ botId, topic, callId });
  const { view, ready } = request;
  if (view.kind === "hidden") return null;
  if (view.kind !== "form")
    return (
      <Rise>
        <AskDone
          botId={botId}
          hue={asker.hue}
          title={t(`asks.request.${view.kind}`)}
          line={t(`asks.request.${view.kind}Line`, { name: asker.name })}
        />
      </Rise>
    );
  return (
    <RequestFrame
      botId={botId}
      asker={asker}
      label={t("asks.request.title", { name: asker.name })}
      what={[
        t(`asks.request.for.${view.action}`),
        ...(view.hosts.length > 0
          ? [t("asks.request.goesTo", { hosts: joinList(view.hosts, i18n.language) })]
          : []),
      ]}
      reason={view.reason}
    >
      <View className="gap-3">
        {view.fields.map((field, index) => (
          <Field
            key={field.name}
            testID={`secret-${index}`}
            label={field.label}
            hint={
              index === view.fields.length - 1
                ? t("asks.request.note", { name: asker.name })
                : undefined
            }
            value={request.valueOf(field.name)}
            onChangeText={(text) => request.type(field.name, text)}
            {...SECRET_INPUT}
          />
        ))}
      </View>
      {view.refused ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="mt-3">
          {t("asks.request.refused", { name: asker.name })}
        </Text>
      ) : null}
      <Buttons>
        <Button
          testID="secret-save"
          variant="primary"
          busy={request.busy}
          disabled={!ready}
          onPress={request.send}
        >
          {t("asks.secret.save")}
        </Button>
      </Buttons>
    </RequestFrame>
  );
}
