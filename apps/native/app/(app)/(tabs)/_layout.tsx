import { Tabs } from "expo-router/js-tabs";
import { View } from "react-native";

import { TabBar } from "@/components/shell/tab-bar";

/** The pages the phone's tabs reach. Each keeps its place while another is open. */
export default function TabsLayout() {
  return (
    <View className="flex-1 bg-bg">
      <Tabs screenOptions={{ headerShown: false }} tabBar={() => <TabBar />}>
        {/* The router draws only the pages named here. */}
        <Tabs.Screen name="index" />
        <Tabs.Screen name="waiting" />
        <Tabs.Screen name="board" />
        <Tabs.Screen name="company" />
      </Tabs>
    </View>
  );
}
