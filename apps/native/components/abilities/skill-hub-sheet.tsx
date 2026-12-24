import type { HubScan, HubSkill } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { useHubInstall, useHubSearch, useStoreWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ScanSearch, ShieldAlert, ShieldCheck, ShieldX, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { StoreItem, StoreSearch } from "./store";

/** Finds know-how in Hermes's skills hub and installs it into this Bot after Hermes's scan. */
export function SkillHubSheet({
  botId,
  name,
  open,
  onOpenChange,
}: {
  botId: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} title={t("abilities.hub.title")}>
      <HubBody botId={botId} name={name} />
    </Sheet>
  );
}

function HubBody({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<HubSkill | null>(null);
  const { trust } = useStoreWords();
  const results = useHubSearch(botId, term);

  return (
    <View className="gap-4 px-5 pt-1">
      {picked ? (
        <HubDetail botId={botId} name={name} skill={picked} onBack={() => setPicked(null)} />
      ) : (
        <>
          <Text size="subhead" tone="ink-2" className="px-1">
            {t("abilities.hub.subtitle", { name })}
          </Text>
          <StoreSearch
            id="hub"
            words="abilities.hub"
            term={term}
            onSearch={setTerm}
            results={results}
            rowOf={(skill) => ({
              key: skill.identifier,
              title: readableName(skill.name),
              description: skill.description,
              note: skill.installed ? t("abilities.hub.installed") : trust(skill),
            })}
            onPick={setPicked}
          />
        </>
      )}
    </View>
  );
}

function HubDetail({
  botId,
  name,
  skill,
  onBack,
}: {
  botId: string;
  name: string;
  skill: HubSkill;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { trust } = useStoreWords();
  const { scan, installed, installing, refusal, ownerOnly, ready, install } = useHubInstall(
    botId,
    skill,
  );

  return (
    <StoreItem back={t("abilities.hub.back")} onBack={onBack} title={readableName(skill.name)}>
      {skill.description ? (
        <Text size="subhead" tone="ink-2">
          {skill.description}
        </Text>
      ) : null}
      <Text size="footnote" tone="ink-2">
        {[trust(skill), skill.source].filter(Boolean).join(" · ")}
      </Text>
      {scan.isPending ? (
        <View accessibilityLiveRegion="polite">
          <Notice icon={ScanSearch}>{t("abilities.hub.scanning")}</Notice>
        </View>
      ) : scan.isError ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {t("abilities.hub.scanFailed")}
        </Notice>
      ) : (
        <ScanResult scan={scan.data} />
      )}
      {installed ? (
        <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="text-center">
          {t("abilities.hub.installedFor", { name })}
        </Text>
      ) : (
        <>
          {refusal ? (
            <Text size="footnote" tone="danger" accessibilityRole="alert" className="text-center">
              {refusal}
            </Text>
          ) : ownerOnly ? (
            <Text size="footnote" tone="ink-2" className="text-center">
              {t("abilities.hub.ownerOnly")}
            </Text>
          ) : null}
          <Button
            testID="hub-install"
            variant="primary"
            size="lg"
            disabled={!ready}
            onPress={install}
          >
            {installing ? t("abilities.hub.installing") : t("abilities.hub.install")}
          </Button>
        </>
      )}
    </StoreItem>
  );
}

const SCAN = {
  block: { icon: ShieldX, tone: "danger" },
  ask: { icon: ShieldAlert, tone: "warning" },
  allow: { icon: ShieldCheck, tone: "ink" },
} as const;

function ScanResult({ scan }: { scan: HubScan }) {
  const { t } = useTranslation();
  const { severity } = useStoreWords();
  const { icon, tone } = SCAN[scan.policy];
  return (
    <View className="gap-2 rounded-xl bg-fill-1 px-4 py-3">
      <View className="flex-row items-start gap-2">
        <Icon icon={icon} tone={tone} />
        <Text size="subhead" strong className="flex-1">
          {t(`abilities.hub.policy.${scan.policy}`)}
        </Text>
      </View>
      {scan.findings.map((finding, index) => (
        <Text key={index} size="footnote" tone="ink-2">
          {`${severity(finding.severity)} · ${finding.description}${finding.file ? ` (${finding.file})` : ""}`}
        </Text>
      ))}
    </View>
  );
}
