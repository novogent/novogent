import { Stack } from "expo-router";

/**
 * The welcome of a new installation: welcome, this phone's language and look, a model, the first
 * Bot, then its chat; or the Bots already here. Each step decides from the setup state whether it
 * still fits, and takes the place of the one before it.
 */
export default function WelcomeLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: "fade" }} />;
}
