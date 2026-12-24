import type { CatalogPlugin } from "@novogent/api/schemas/abilities";
import { usePluginInstall, usePluginSearch, useStoreWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ExternalLink, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

import { PluginKeys } from "./plugin-sheet";
import { Lines } from "./section";
import { StoreItem, StoreSearch } from "./store";

/** Finds plugins in Hermes's curated catalog and installs one into this Bot. */
export function PluginStoreSheet({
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
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("abilities.plugins.store.title")}
    >
      <StoreBody botId={botId} name={name} />
    </Sheet>
  );
}

function StoreBody({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<CatalogPlugin | null>(null);
  const { tier } = useStoreWords();
  const results = usePluginSearch(botId, term);

  return (
    <View className="gap-4 px-5 pt-1">
      {picked ? (
        <PluginDetail botId={botId} name={name} plugin={picked} onBack={() => setPicked(null)} />
      ) : (
        <>
          <Text size="subhead" tone="ink-2" className="px-1">
            {t("abilities.plugins.store.subtitle", { name })}
          </Text>
          <StoreSearch
            id="plugin"
            words="abilities.plugins.store"
            term={term}
            onSearch={setTerm}
            results={results}
            rowOf={(plugin) => ({
              key: plugin.name,
              title: plugin.title,
              description: plugin.description,
              note: plugin.installed ? t("abilities.plugins.store.installed") : tier(plugin),
            })}
            onPick={setPicked}
          />
        </>
      )}
    </View>
  );
}

function PluginDetail({
  botId,
  name,
  plugin,
  onBack,
}: {
  botId: string;
  name: string;
  plugin: CatalogPlugin;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { workspace } = useSession();
  const { tier } = useStoreWords();
  const { owner, ownerOnly, installed, installing, failed, install } = usePluginInstall(
    botId,
    plugin,
  );
  const list = (items: string[]) =>
    new Intl.ListFormat(i18n.language, { type: "unit" }).format(items);
  const meta = [
    tier(plugin),
    plugin.maintainer ? t("abilities.plugins.store.by", { maintainer: plugin.maintainer }) : null,
    plugin.version ? t("abilities.plugins.store.version", { version: plugin.version }) : null,
  ].filter(Boolean);
  const link = plugin.docsUrl ?? plugin.repo;
  const adds = [
    plugin.tools.length > 0
      ? t("abilities.plugins.store.tools", {
          count: plugin.tools.length,
          tools: list(plugin.tools),
        })
      : null,
    plugin.hooks > 0 ? t("abilities.plugins.store.hooks", { count: plugin.hooks, name }) : null,
    plugin.needsKeys.length > 0
      ? t("abilities.plugins.store.keys", { keys: list(plugin.needsKeys) })
      : null,
  ].filter((line) => line !== null);

  return (
    <StoreItem back={t("abilities.plugins.store.back")} onBack={onBack} title={plugin.title}>
      <Text size="footnote" tone="ink-2">
        {meta.join(" · ")}
      </Text>
      {plugin.description ? (
        <Text size="subhead" tone="ink-2" selectable>
          {plugin.description}
        </Text>
      ) : null}
      {link ? (
        <View className="items-start">
          <Button
            icon={ExternalLink}
            accessibilityRole="link"
            onPress={() => void openLink(link, workspace.origin)}
          >
            {t("abilities.plugins.store.docs")}
          </Button>
        </View>
      ) : null}
      {adds.length > 0 ? (
        <View className="gap-1.5 rounded-xl bg-fill-1 px-4 py-3">
          <Text size="subhead" strong>
            {t("abilities.plugins.store.adds")}
          </Text>
          <Lines lines={adds} />
        </View>
      ) : null}
      {plugin.knownIssues > 0 ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("abilities.plugins.store.knownIssues", { count: plugin.knownIssues })}
        </Notice>
      ) : null}
      {installed ? (
        <>
          <Text
            size="subhead"
            tone="ink-2"
            accessibilityLiveRegion="polite"
            className="text-center"
          >
            {t("abilities.plugins.store.installedFor", { name })}
          </Text>
          {owner && plugin.needsKeys.length > 0 ? (
            <PluginKeys botId={botId} plugin={plugin.name} />
          ) : null}
        </>
      ) : plugin.tooNew ? (
        <Text size="subhead" tone="ink-2" className="text-center">
          {t("abilities.plugins.store.tooNew")}
        </Text>
      ) : (
        <>
          <Text
            size="footnote"
            tone={failed ? "danger" : "ink-2"}
            accessibilityRole={failed ? "alert" : undefined}
            className="text-center"
          >
            {failed
              ? t("abilities.plugins.store.installFailed")
              : ownerOnly
                ? t("abilities.plugins.store.ownerOnly")
                : t("abilities.plugins.store.consent", { name })}
          </Text>
          <Button
            testID="plugin-install"
            variant="primary"
            size="lg"
            disabled={!owner || installing}
            onPress={install}
          >
            {installing
              ? t("abilities.plugins.store.installing")
              : t("abilities.plugins.store.install")}
          </Button>
        </>
      )}
    </StoreItem>
  );
}
