import { useRemember } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowUp } from "lucide-react-native";
import { View } from "react-native";

import { TellField } from "./note-card";

/**
 * "Tell {name} something to remember": the words go to the Bot Chat as a request, and the Bot
 * saves them with its own memory tool. `onSent` lets the list watch for the new entry.
 */
export function RememberField({
  botId,
  name,
  onSent,
}: {
  botId: string;
  name: string;
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const { text, setText, state, ready, send } = useRemember(botId, onSent);
  return (
    <View className="gap-1.5">
      <TellField
        id="remember"
        label={t("memory.remember.placeholder", { name })}
        value={text}
        onChange={setText}
        onSend={send}
        ready={ready}
        sendLabel={t("memory.remember.send")}
        returnKey="send"
        icon={ArrowUp}
      />
      {state === "sent" || state === "failed" ? (
        <Text
          size="footnote"
          tone={state === "failed" ? "danger" : "ink-2"}
          accessibilityLiveRegion="polite"
          className="px-4"
        >
          {state === "sent" ? t("memory.remember.sent", { name }) : t("memory.remember.failed")}
        </Text>
      ) : null}
    </View>
  );
}
