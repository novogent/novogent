import { Outlet, createFileRoute } from "@tanstack/react-router";

import { SettingsWideFrame } from "@/components/settings/frame";
import { useWide } from "@/components/shell/browser";

export const Route = createFileRoute("/_auth/settings")({
  component: SettingsLayout,
});

/**
 * Settings and its sections. A phone opens Settings as a list whose rows push each section's page;
 * the wide frame holds the sections nav card beside the open one.
 */
function SettingsLayout() {
  const wide = useWide();
  return wide ? (
    <SettingsWideFrame>
      <Outlet />
    </SettingsWideFrame>
  ) : (
    <Outlet />
  );
}
