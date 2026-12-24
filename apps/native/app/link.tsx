import { hostOf, isAllowedOrigin } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";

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
  if (known) return <StartPage intro={t("desktop.setup.connecting")} />;
  const host = isAllowedOrigin(server) ? hostOf(server) : "";
  return (
    <StartPage
      title={t("phone.groups.link.title")}
      titleId="link-unknown"
      intro={t("phone.groups.link.body", { host })}
      onBack={() => leave("/")}
      backId="link-home"
    >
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
    </StartPage>
  );
}
