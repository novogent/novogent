import { BOT_NAME_MAX, BOT_ROLE_MAX } from "@novogent/api/schemas/bots";
import { BOT_PICTURE } from "@novogent/api/schemas/picture";
import { type BotDraft, draftAvatar, editBotDraft, freeNames } from "@novogent/core";
import { useEditedFace, useRotating } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ImageUp, Palette } from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { AvatarDrawer } from "@/components/avatar-editor/drawer";
import { BotFace } from "@/components/bot-face";
import { PictureChoice } from "@/components/settings/picture-choice";

import { AnswerStyleFields, InstructionsField } from "./told-fields";

/**
 * The Bot editor's fields: its face, which opens the sheet its look is edited in, the name with a
 * rotating suggestion, a picture of its own, what the Bot is for, its instructions and how it
 * answers. The new Bot screen and the Bot page bring the button that saves them.
 */
export function EditorFields({
  draft,
  original,
  onChange,
  onSubmit,
  faceId,
  takenNames,
  busy = false,
  children,
}: {
  draft: BotDraft;
  /** The Bot as it is saved; left out for a new one. */
  original?: BotDraft;
  onChange: (draft: BotDraft) => void;
  onSubmit: () => void;
  /** The id whose face the preview shows: the Bot's, or the one a new Bot will get. */
  faceId: string;
  takenNames: readonly string[];
  busy?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const still = useReducedMotion();
  const set = (patch: Partial<BotDraft>) => onChange(editBotDraft(draft, patch));
  const { settled, state, playDone } = useEditedFace(faceId, busy);
  const free = useMemo(() => freeNames(takenNames), [takenNames]);
  const suggestion = useRotating(free, 2400, !draft.name && !still);
  const look = draftAvatar(draft.avatar, settled);
  const [dressing, setDressing] = useState(false);
  const role = draft.role.trim();

  return (
    <View className="gap-5">
      <View className="items-center gap-3">
        <Pressable
          accessibilityLabel={t("botEditor.editLook")}
          disabled={busy}
          onPress={() => setDressing(true)}
          className="size-28 items-center justify-center"
        >
          <BotFace
            botId={settled}
            hue={draft.hue}
            size={96}
            state={state}
            look={look}
            image={draft.image}
          />
        </Pressable>
        <View accessible={false} importantForAccessibility="no-hide-descendants">
          <Text
            size="title"
            tone={draft.name.trim() ? "ink" : "ink-2"}
            numberOfLines={1}
            className="text-center"
          >
            {draft.name.trim() || suggestion}
          </Text>
          {role ? (
            <Text size="footnote" tone="ink-2" numberOfLines={1} className="text-center">
              {role}
            </Text>
          ) : null}
        </View>
        <Button
          testID="edit-look"
          size="sm"
          icon={Palette}
          disabled={busy}
          onPress={() => setDressing(true)}
        >
          {t("botEditor.editLook")}
        </Button>
      </View>

      <Field
        testID="bot-name"
        label={t("botEditor.name")}
        editable={!busy}
        value={draft.name}
        onChangeText={(name) => set({ name })}
        placeholder={suggestion}
        maxLength={BOT_NAME_MAX}
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect={false}
      />

      <PictureChoice
        label={t("botEditor.picture")}
        action="bot-picture"
        fit="cover"
        size={BOT_PICTURE}
        chosen={draft.image !== null}
        saving={busy}
        failed={null}
        note={draft.image ? t("botEditor.pictureWorn") : t("botEditor.pictureNote")}
        onPick={(image) => {
          set({ image });
          if (image) playDone();
        }}
        mark={
          draft.image ? (
            <BotFace botId={settled} hue={draft.hue} size={64} still image={draft.image} />
          ) : (
            <View className="size-16 items-center justify-center rounded-full bg-fill-2">
              <Icon icon={ImageUp} size={24} tone="ink-2" />
            </View>
          )
        }
      />

      <Field
        testID="bot-role"
        label={t("botEditor.role")}
        editable={!busy}
        value={draft.role}
        onChangeText={(next) => set({ role: next })}
        placeholder={t("botEditor.rolePlaceholder")}
        maxLength={BOT_ROLE_MAX}
        autoComplete="off"
      />

      <InstructionsField
        draft={draft}
        original={original}
        disabled={busy}
        onSoul={(soul) => set({ soul })}
      />

      <AnswerStyleFields
        draft={draft}
        disabled={busy}
        onStyle={(answerStyle) => set({ answerStyle })}
        face={<BotFace botId={settled} hue={draft.hue} size={24} look={look} image={draft.image} />}
      />

      {children}

      {dressing ? (
        <AvatarDrawer
          botId={settled}
          hue={draft.hue}
          look={look}
          pictured={draft.image !== null}
          onLook={(avatar, hue) => set({ avatar, hue })}
          onClose={() => setDressing(false)}
          onSave={original ? onSubmit : undefined}
        />
      ) : null}
    </View>
  );
}
