import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { WhatsNewOnUpdate } from "@/components/settings/whats-new";
import { Shell } from "@/components/shell/shell";
import { useShownPath } from "@/components/shell/shown-path";
import { returnTo, sessionQuery } from "@/lib/session";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
  beforeLoad: async ({ context, location }) => {
    // A server that does not answer gets about seven seconds (a restart, an update) before the
    // sign-in takes over the wait; only the server's own "no session" means signed out.
    // A session the server confirmed in the last minute lets a navigation through without asking
    // again; no session is always asked, so a sign-in made since is seen at once.
    const session = await context.queryClient
      .fetchQuery({
        ...sessionQuery,
        retry: 3,
        staleTime: (query) => (query.state.data ? 60_000 : 0),
      })
      .catch(() => null);
    if (!session) {
      const back = returnTo(location.href);
      throw redirect({ to: "/login", search: back ? { redirect: back } : {} });
    }
  },
});

/** Every signed-in page sits in the app frame (the roster beside it on wide screens), except the welcome. */
function AuthLayout() {
  const welcome = useShownPath().startsWith("/welcome");
  if (welcome) return <Outlet />;
  return (
    <Shell>
      <Outlet />
      <WhatsNewOnUpdate />
    </Shell>
  );
}
