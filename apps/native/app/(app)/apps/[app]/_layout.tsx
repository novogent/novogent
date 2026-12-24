import { Slot, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { AppScreen } from "@/components/apps/app-screen";
import { ShownPageContext } from "@/components/apps/shown-page";

/**
 * A company app at `/apps/<name>` and its own pages under it. The screen stands here, over the
 * routes of the pages, so it and the open app stay while the address moves between them.
 */
export default function AppLayout() {
  const { app } = useLocalSearchParams<{ app: string }>();
  const [page, setPage] = useState<string | null>(null);
  return (
    <ShownPageContext value={setPage}>
      <AppScreen key={app} name={app} page={page} />
      <View className="absolute size-0">
        <Slot />
      </View>
    </ShownPageContext>
  );
}
