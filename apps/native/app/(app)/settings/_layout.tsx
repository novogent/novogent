import { Stack } from "expo-router";

/** The pages of Settings, each opened over the one that led to it. */
export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
