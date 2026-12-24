import { useLocalSearchParams } from "expo-router";

import { BotGate } from "@/components/bot-page/rights";
import { PasswordsScreen } from "@/components/passwords/passwords-screen";

/** The passwords and keys a Bot uses; `?add=true` opens the form of a new one. */
export default function PasswordsRoute() {
  const { botId, add } = useLocalSearchParams<{ botId: string; add?: string }>();
  return (
    <BotGate botId={botId} need="manage">
      <PasswordsScreen key={botId} botId={botId} add={add === "true"} />
    </BotGate>
  );
}
