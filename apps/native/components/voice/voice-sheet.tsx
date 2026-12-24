import type { VoiceChoice, VoiceOption } from "@novogent/api/schemas/voice";
import { useVoiceChoices } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { useVoicePlatform } from "@/lib/audio";

import { CallModes } from "./call-modes";

/**
 * Which voice the Bots hear and speak with: Hermes's own, or a service's API with the person's key.
 * A press saves (there is no Done) and a voice that can speak says hello, which is the test that it
 * works. The sheet always reads and previews the named Bot, even when saving for every Bot.
 */
export function VoiceSheet({
  open,
  onOpenChange,
  botId,
  name,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  botId: string;
  name: string;
  hue?: number;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} title={t("voice.title")}>
      <View className="gap-4 px-4">
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("voice.sheet.description", { name })}
        </Text>
        {/* The closing sheet keeps its content, so the choices stand until it has left. */}
        <VoiceChoices key={botId} botId={botId} name={name} />
      </View>
    </Sheet>
  );
}

function VoiceChoices({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const choices = useVoiceChoices({ botId, name, platform: useVoicePlatform() });
  const { status, owner, saving, everyBot, keyFor } = choices;

  if (status.isPending) return <ListSkeleton rows={3} />;
  if (status.isError)
    return <LoadError message={t("voice.sheet.loadError")} onRetry={() => void status.refetch()} />;
  const voice = status.data;
  const details = [
    t("voice.sheet.details", {
      name,
      hearing: voice.hearing ?? t("voice.sheet.nothing"),
      speaking: voice.speaking ?? t("voice.sheet.nothing"),
    }),
    ...(voice.hears ? [] : [t("voice.sheet.cantHear")]),
    ...(voice.speaks ? [] : [t("voice.sheet.cantSpeak")]),
  ].join(" · ");
  return (
    <>
      {owner ? (
        <ListGroup>
          <Row
            title={t("voice.sheet.everyBot")}
            subtitle={t(everyBot ? "voice.sheet.all" : "voice.sheet.only", { name })}
            trailing={
              <Switch
                testID="voice-every-bot"
                label={t("voice.sheet.everyBot")}
                checked={everyBot}
                disabled={saving}
                onCheckedChange={choices.setEveryBot}
              />
            }
          />
        </ListGroup>
      ) : null}
      <ListGroup footer={choices.member ? `${details}\n${t("voice.sheet.member")}` : details}>
        {voice.options.map((option) => {
          const inUse = voice.inUse === option.id;
          const busy = choices.busy(option);
          return (
            <View key={option.id}>
              <Row
                testID={`voice-option-${option.id}`}
                title={t(`voice.sheet.options.${option.id}`)}
                subtitle={
                  option.needs === "setup"
                    ? t(
                        voice.settingUp
                          ? "voice.sheet.settingUpNote"
                          : "voice.sheet.needsSetupNote",
                        {
                          name,
                        },
                      )
                    : t(`voice.sheet.notes.${option.id}`)
                }
                chosen={inUse && !busy}
                disabled={!owner || saving}
                trailing={
                  busy ? (
                    <ActivityIndicator size="small" />
                  ) : inUse || !owner ? undefined : (
                    <Needs option={option} />
                  )
                }
                onPress={() => choices.pick(option)}
              />
              {keyFor === option.id && owner ? (
                <KeyForm
                  key={String(everyBot)}
                  choice={option.id}
                  name={name}
                  everyBot={everyBot}
                  pending={saving}
                  error={choices.keyProblem}
                  onKey={(key) => choices.giveKey(option.id, key)}
                />
              ) : null}
            </View>
          );
        })}
        {voice.inUse === "other" ? (
          <Row title={t("voice.sheet.other")} subtitle={t("voice.sheet.otherNote")} chosen />
        ) : null}
      </ListGroup>
      <CallModes
        botId={botId}
        name={name}
        everyBot={everyBot}
        disabled={!owner || saving}
        choose={choices.callMode}
      />
    </>
  );
}

function Needs({ option }: { option: VoiceOption }) {
  const { t } = useTranslation();
  if (option.needs !== "key" && option.needs !== "setup") return null;
  return (
    <Text size="footnote" strong>
      {t(option.needs === "key" ? "voice.sheet.addKey" : "voice.sheet.setUp")}
    </Text>
  );
}

/** Changing the scope unmounts this form so a pasted key cannot follow the switch. */
function KeyForm({
  name,
  everyBot,
  choice,
  pending,
  error,
  onKey,
}: {
  name: string;
  everyBot: boolean;
  choice: VoiceChoice;
  pending: boolean;
  error: string | null;
  onKey: (key: string) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [shown, setShown] = useState(false);
  const send = () => {
    if (!pending && value.trim()) onKey(value.trim());
  };
  return (
    <View className="gap-3 px-4 pt-1 pb-4">
      <Field
        testID="voice-key"
        label={t("voice.sheet.keyLabel", { name: t(`voice.sheet.options.${choice}`) })}
        hint={t(everyBot ? "voice.sheet.keyPrivacyAll" : "voice.sheet.keyPrivacy", { name })}
        error={error ?? undefined}
        value={value}
        onChangeText={setValue}
        placeholder={t("voice.sheet.keyPlaceholder")}
        editable={!pending}
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="done"
        onSubmitEditing={send}
      />
      <Button size="sm" variant="quiet" onPress={() => setShown(!shown)}>
        {t(shown ? "voice.sheet.hideKey" : "voice.sheet.showKey")}
      </Button>
      <Button
        testID="voice-key-save"
        variant="primary"
        size="lg"
        disabled={!value.trim()}
        busy={pending}
        onPress={send}
      >
        {pending
          ? t("voice.sheet.checking")
          : t(everyBot ? "voice.sheet.useKeyAll" : "voice.sheet.useKey")}
      </Button>
    </View>
  );
}
