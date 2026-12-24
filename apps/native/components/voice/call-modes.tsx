import { CALL_MODES } from "@novogent/api/schemas/voice";
import { blockedEngine, useCallModes, type useCallModeChoice } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { ActivityIndicator } from "react-native";

/** Availability and the current mode always describe the named Bot, even when applying to all. */
export function CallModes({
  botId,
  name,
  everyBot,
  disabled,
  choose,
}: {
  botId: string;
  name: string;
  everyBot: boolean;
  disabled: boolean;
  choose: ReturnType<typeof useCallModeChoice>;
}) {
  const { t } = useTranslation();
  const live = useCallModes(botId);
  if (!live) return null;
  return (
    <ListGroup
      title={t("voice.calls.title")}
      footer={t("voice.calls.now", { name, mode: t(`voice.calls.modes.${live.mode}`) })}
    >
      {CALL_MODES.map((mode) => {
        const chosen = live.selected === mode;
        const needs = blockedEngine(live, mode);
        const busy = choose.isPending && choose.variables?.mode === mode;
        return (
          <Row
            key={mode}
            testID={`call-mode-${mode}`}
            title={t(`voice.calls.modes.${mode}`)}
            subtitle={t(needs ? `voice.calls.needs.${needs}` : `voice.calls.notes.${mode}`)}
            chosen={chosen && !busy}
            disabled={disabled || needs !== null}
            trailing={busy ? <ActivityIndicator size="small" /> : undefined}
            onPress={() => {
              if (!chosen || everyBot) choose.mutate({ botId, everyBot, mode });
            }}
          />
        );
      })}
    </ListGroup>
  );
}
