import { Stack } from "expo-router";

import { Shell } from "@/components/shell/shell";
import { Gate } from "@/components/start";

/**
 * Everything behind the sign-in, at the web's own addresses. Without a workspace and a person the
 * start pages stand in its place, and the page a link asked for opens after them.
 */
export default function AppLayout() {
  return (
    <Gate>
      <Shell>
        <Stack screenOptions={{ headerShown: false }} />
      </Shell>
    </Gate>
  );
}
