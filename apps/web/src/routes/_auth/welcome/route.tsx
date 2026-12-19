import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_auth/welcome")({
  component: WelcomeLayout,
});

/**
 * The welcome of a new installation: welcome, this device's language and look, a model, the first
 * Bot, then its chat; or the Bots already here. Each step is a route below, and each decides from
 * the setup state whether it still fits (components/onboarding/setup.ts).
 */
function WelcomeLayout() {
  return (
    <div className="min-h-pane bg-bg">
      <Outlet />
    </div>
  );
}
