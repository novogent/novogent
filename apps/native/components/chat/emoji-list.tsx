import { useTranslation } from "@novogent/i18n";
import { Field } from "@novogent/ui-native/components/field";
import { useState } from "react";

/** One emoji with its skin tone, its joined parts or its flag; digits and marks are not one. */
const ONE =
  /(?:\p{RI}{2}|(?!\d)\p{Emoji}(?:\p{EMod}|\uFE0F\u20E3?)?(?:\u200D\p{Emoji}(?:\p{EMod}|\uFE0F)?)*)/u;

/**
 * Any emoji, from the phone's own emoji keyboard, which has its search and skin tones: the first
 * one typed is picked.
 */
export function EmojiList({ onPick }: { onPick: (emoji: string) => void }) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  return (
    <Field
      testID="any-emoji"
      label={t("chat.emoji.pick")}
      hint={t("phone.chat.emojiHint")}
      value={typed}
      autoCorrect={false}
      onChangeText={(text) => {
        const emoji = ONE.exec(text)?.[0];
        setTyped(emoji ? "" : text.slice(-1).trim());
        if (emoji) onPick(emoji);
      }}
    />
  );
}
