import { useBotOf } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState } from "@novogent/ui-native/components/states";
import type { ReactNode } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { back, type Path } from "@/lib/go";

export { useBotOf } from "@novogent/core/queries";

/**
 * A page of one Bot, with Back to the Bot's page unless `home` names another, or the Bot's offline
 * face when it does not exist.
 */
export function BotSubpage({
  botId,
  title,
  intro,
  home,
  actions,
  children,
}: {
  botId: string;
  title: string;
  intro?: string;
  /** Where Back goes when a link opened this page first; the Bot's page unless given. */
  home?: Path;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { missing } = useBotOf(botId);
  if (missing)
    return (
      <View className="flex-1 justify-center bg-bg px-5">
        <EmptyState
          art={<BotFace botId={botId} size={64} state="offline" />}
          title={t("bots.notFound")}
          action={<Button onPress={() => back("/")}>{t("common.back")}</Button>}
        />
      </View>
    );
  return (
    <Page
      title={title}
      intro={intro}
      onBack={() => back(home ?? `/bots/${botId}/about`)}
      actions={actions}
    >
      {children}
    </Page>
  );
}
