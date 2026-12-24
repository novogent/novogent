import type { RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { EmptyState } from "@novogent/ui-native/components/states";
import type { ReactNode } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { back, go } from "@/lib/go";

/** What a screen or control of a Bot asks for: one of the person's rights on it, or an owner. */
export type BotNeed = keyof RosterRow["can"] | "owner";

/**
 * What the person may do with the Bot, from the live roster, so a screen follows a changed right.
 * The server decides every call; this only leaves out what it would refuse.
 */
export function useBotRights(botId: string) {
  const { roster } = useShell();
  const row = roster.rows.find((each) => each.id === botId);
  return {
    row,
    may: (need: BotNeed): boolean => (need === "owner" ? roster.owner : row?.can[need] === true),
  };
}

/** The screens that make a Bot, or with `owner` bring one in; anyone else reads whom to ask. */
export function MakerGate({ owner = false, children }: { owner?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  if (roster.status !== "ready" || (owner ? roster.owner : roster.canMake)) return children;
  return (
    <View testID="not-given" className="flex-1 justify-center gap-3 bg-bg px-5">
      <EmptyState
        art={<BotFace botId="novogent" size={64} />}
        title={t("botEditor.ownerOnly.title")}
        body={t("botEditor.ownerOnly.body")}
        action={
          <View className="flex-row flex-wrap justify-center gap-2">
            <Button onPress={() => back("/")}>{t("common.back")}</Button>
            <Button onPress={() => go("/company/organization")}>
              {t("roster.state.noneAction")}
            </Button>
          </View>
        }
      />
    </View>
  );
}

/** A Bot's screen for whoever holds `need`; anyone else reads whom to ask, and nothing is loaded. */
export function BotGate({
  botId,
  need,
  children,
}: {
  botId: string;
  need: BotNeed;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { row, may } = useBotRights(botId);
  // An unlisted Bot, or a roster still loading, is the screen's own to answer.
  if (!row || may(need)) return children;
  return (
    <View testID="not-given" className="flex-1 justify-center bg-bg px-5">
      <EmptyState
        art={<BotFace botId={botId} size={64} />}
        title={t("botPage.notGiven.title", { name: row.bot.name })}
        body={t(need === "owner" ? "botPage.notGiven.owner" : "botPage.notGiven.body")}
        action={<Button onPress={() => back(`/bots/${botId}/about`)}>{t("common.back")}</Button>}
      />
    </View>
  );
}
