import type { MaintenanceRisk } from "@novogent/api/schemas/settings";
import {
  type RepairLine,
  useHermesOffline,
  useRepairOffer,
  useRiskText,
  type useRepair,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Text, type TextTone } from "@novogent/ui-native/components/text";
import { ScrollView, View } from "react-native";

import { MONO } from "@/components/chat/markdown";
import { go } from "@/lib/go";

import { Folded } from "./server-parts";

export { useHermesReach, useRepair, reachAfterRestart } from "@novogent/core/queries";

const TONE: Record<Extract<RepairLine, { type: "line" }>["tone"], TextTone> = {
  step: "ink",
  info: "ink-2",
  ok: "ink",
  warn: "warning",
  fail: "danger",
  output: "ink-3",
};

/** A repair's steps as they run, then how it ended. */
export function RepairProgress({ repair }: { repair: ReturnType<typeof useRepair> }) {
  const { t } = useTranslation();
  const { ending, lines } = repair;
  return (
    <>
      {lines.length > 0 ? (
        <ScrollView
          nestedScrollEnabled
          accessibilityLiveRegion="polite"
          className="max-h-72 rounded-lg bg-fill-1"
          contentContainerClassName="gap-1 px-3 py-2.5"
        >
          {lines.map((line, index) =>
            line.type === "note" ? (
              <View key={index} className="gap-0.5 py-1">
                {line.title ? (
                  <Text size="footnote" strong>
                    {line.title}
                  </Text>
                ) : null}
                <Text size="caption" tone="ink-2" selectable style={MONO}>
                  {line.body}
                </Text>
              </View>
            ) : (
              <Text
                key={index}
                size={line.tone === "output" ? "caption" : "footnote"}
                tone={TONE[line.tone]}
                style={line.tone === "output" ? MONO : undefined}
              >
                {line.text}
              </Text>
            ),
          )}
        </ScrollView>
      ) : null}
      {ending ? (
        <Text
          testID={`repair-${ending}`}
          size="subhead"
          tone={ending === "restarting" ? "ink" : "danger"}
          accessibilityLiveRegion="polite"
        >
          {t(`settings.repair.${ending}`)}
        </Text>
      ) : null}
    </>
  );
}

/** Names the computers whose Bots an update or a repair would stop, which keeps it from here. */
export function MaintenanceWarning({ risk }: { risk: MaintenanceRisk }) {
  return (
    <Text size="footnote" tone="ink-2">
      {useRiskText(risk)}
    </Text>
  );
}

/**
 * What a page that needs Hermes shows when the server can't reach it: the failure and Try again,
 * and for the company's owner on an installation the repair of the connection, with Hermes's own
 * words on the cause and the repair's steps as they run.
 */
export function HermesOffline({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const { repair, repairable, reason, risk, busy } = useHermesOffline();
  return (
    <Card>
      <View testID="hermes-offline" className="gap-4 px-5 py-5">
        <Text size="subhead" tone="ink-2" accessibilityRole="alert">
          {t("settings.hermesOffline")}
        </Text>
        {repairable ? (
          <Text size="footnote" tone="ink-2">
            {t("settings.repair.intro")}
          </Text>
        ) : null}
        {reason ? <Folded label={t("settings.repair.reason")} text={reason} /> : null}
        {risk ? <MaintenanceWarning risk={risk} /> : null}
        <RepairProgress repair={repair} />
        <View className="flex-row flex-wrap gap-2">
          {repairable || busy ? (
            <Button
              testID="hermes-repair"
              variant="primary"
              busy={busy}
              onPress={() => void repair.start()}
            >
              {t(busy ? "settings.repair.running" : "settings.repair.start")}
            </Button>
          ) : null}
          <Button onPress={onRetry}>{t("common.retry")}</Button>
        </View>
      </View>
    </Card>
  );
}

/**
 * The way from a screen that can't reach Hermes to its repair on Settings, Server: only for the
 * company's owner, and only when the server answers and says it can repair the connection.
 */
export function HermesRepairLink({ size = "md" }: { size?: "sm" | "md" }) {
  const { t } = useTranslation();
  if (!useRepairOffer()) return null;
  return (
    <Button testID="hermes-repair-link" size={size} onPress={() => go("/settings/server")}>
      {t("settings.repair.start")}
    </Button>
  );
}
