import { homeRosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useToast } from "@novogent/ui-native/components/toast";
import { MessageCircle } from "lucide-react-native";
import { ScrollView, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";
import { Pressable } from "@novogent/ui-native/components/pressable";

import { NeedTag, useRosterWords } from "./row";

/**
 * The page beside the list while no chat is open: the person's Bot with the way to its chat, and the
 * first Bots that wait for them. With several Bots and none chosen it asks which one is theirs.
 */
export function HomePane() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const words = useRosterWords();
  const toast = useToast();
  const main = homeRosterRow(roster.rows, roster.primaryId);
  const open = roster.rows.filter((row) => row.can.message);
  if (roster.status === "loading" && !main) return <View className="flex-1 bg-bg" />;
  const keeps = main?.bot.isDefault;
  const name = main?.bot.name ?? "";
  const choosing = !main && open.length > 1;
  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 32 }}
    >
      <View className="w-full max-w-xl items-center gap-7 self-center">
        <View className="items-center gap-3">
          <BotFace botId={main?.id ?? "novogent"} size={96} state={main?.face} featured />
          <Text size="large" accessibilityRole="header" className="text-center">
            {main
              ? t(keeps ? "roster.pane.keepsTrack" : "roster.pane.yours", { name })
              : t(choosing ? "roster.home.title" : "roster.pane.title")}
          </Text>
          <Text size="subhead" tone="ink-2" className="max-w-100 text-center">
            {main
              ? t(keeps ? "roster.pane.giveWork" : "roster.pane.writeHere", { name })
              : t(choosing ? "roster.home.text" : "roster.pane.text")}
          </Text>
        </View>
        {main ? (
          <Button
            testID="home-chat"
            variant="primary"
            icon={MessageCircle}
            onPress={() => go(`/bots/${main.id}`)}
          >
            {name}
          </Button>
        ) : null}
        {choosing ? (
          <View className="w-full flex-row flex-wrap justify-center gap-3">
            {open.map((row) => (
              <Pressable
                key={row.id}
                onPress={() =>
                  void roster
                    .setPrimary(row.id)
                    .catch(() => toast({ text: t("roster.home.failed") }))
                }
                className="w-40 items-center gap-3 rounded-3xl bg-elevated p-4 shadow-card"
              >
                <BotFace botId={row.id} size={56} state={row.face} />
                <Text strong numberOfLines={1}>
                  {row.bot.name}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {roster.waiting.length > 0 ? (
          <View className="w-full flex-row flex-wrap justify-center gap-3">
            {roster.waiting.slice(0, 4).map((card) => (
              <Pressable
                key={card.ask.id}
                onPress={() => go(`/bots/${card.bot.id}`)}
                className="w-64 gap-2.5 rounded-2xl bg-elevated p-3.5 shadow-card"
              >
                <View className="flex-row items-center gap-2">
                  <BotFace botId={card.bot.id} size={28} state="waiting" />
                  <Text size="subhead" strong numberOfLines={1} className="flex-1">
                    {card.bot.name}
                  </Text>
                  <NeedTag need={card.need} />
                </View>
                <Text size="footnote" numberOfLines={2}>
                  {words.need(card.need)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
