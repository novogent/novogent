import { useLocalSearchParams } from "expo-router";

import { BotGate } from "@/components/bot-page/rights";
import { ConnectionsScreen } from "@/components/connections/connections-screen";

/** A Bot's connections; `?connection=` opens one and `?add=address` adds one by its address. */
export default function ConnectionsRoute() {
  const { botId, connection, add } = useLocalSearchParams<{
    botId: string;
    connection?: string;
    add?: string;
  }>();
  return (
    <BotGate botId={botId} need="manage">
      <ConnectionsScreen
        key={botId}
        botId={botId}
        connection={
          connection && /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(connection) ? connection : undefined
        }
        byAddress={add === "address"}
      />
    </BotGate>
  );
}
