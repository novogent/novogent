import { hostOf, isAllowedOrigin } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { StartPage } from "@/components/start-page";
import type { Path } from "@/lib/go";
import { linkedPage } from "@/lib/links";
import { chooseWorkspace, closeWorkspace, workspaceAt } from "@/lib/workspaces";

/** Leaves for a page of the app, which stands below this one, or takes its place. */
const leave = (to: Path) => router.dismissTo(to as Href);

/**
 * Where a link of another workspace lands: one this phone knows opens with the sign-in it has, then
 * the page. For one it does not know, it says so and signs in nowhere.
 */
export default function Link() {
  const { t } = useTranslation();
  const { server = "", to = "/" } = useLocalSearchParams<{ server?: string; to?: string }>();
  // Read once: adding the workspace changes what the phone knows.
  const [known] = useState(() => workspaceAt(server).workspace?.id);
  useEffect(() => {
    if (!known) return;
    if (workspaceAt(server).open !== known) chooseWorkspace(known);
    leave(linkedPage(to) ?? "/");
  }, [known, server, to]);
  if (known)
    return (
      <StartPage>
        <Text accessibilityLiveRegion="polite" tone="ink-2">
          {t("desktop.setup.connecting")}
        </Text>
      </StartPage>
    );
  const host = isAllowedOrigin(server) ? hostOf(server) : "";
  return (
    <StartPage>
      <View className="gap-2">
        <Text testID="link-unknown" accessibilityRole="header" size="large">
          {t("phone.groups.link.title")}
        </Text>
        <Text tone="ink-2">{t("phone.groups.link.body", { host })}</Text>
      </View>
      <View className="gap-3">
        <Button
          testID="link-add"
          variant="primary"
          size="lg"
          onPress={() => {
            closeWorkspace();
            leave("/");
          }}
        >
          {t("shell.companies.add")}
        </Button>
        <Button testID="link-home" size="lg" onPress={() => leave("/")}>
          {t("phone.notFound.home")}
        </Button>
      </View>
    </StartPage>
  );
}
