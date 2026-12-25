import { keepStorageFor } from "@novogent/core";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { WhatsNewOnUpdate } from "@/components/settings/whats-new";
import { Shell } from "@/components/shell/shell";
import { useShownPath } from "@/components/shell/shown-path";
import { deviceStorage } from "@/lib/device-storage";
import { lastSession, returnTo, sessionQuery } from "@/lib/session";

/** The person whose pages this document holds in memory. */
let shownTo: string | null = null;

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
  beforeLoad: async ({ context, location }) => {
    // A server that does not answer gets about seven seconds (a restart, an update) before the
    // sign-in takes over the wait; only the server's own "no session" means signed out.
    // A session the server confirmed in the last minute lets a navigation through without asking
    // again; no session is always asked, so a sign-in made since is seen at once. Without an answer
    // the pages this document already shows somebody stay open to them: offline, moving to another
    // page must not end in the sign-in, and the server still checks every call.
    const known = lastSession();
    const held = known && known.user.id === shownTo ? known : null;
    const session = await context.queryClient
      .fetchQuery({
        ...sessionQuery,
        retry: held ? false : 3,
        staleTime: (query) => (query.state.data ? 60_000 : 0),
      })
      .catch(() => held);
    if (!session) {
      const back = returnTo(location.href);
      throw redirect({ to: "/login", search: back ? { redirect: back } : {} });
    }
    // Somebody else signed in, here or in another tab: a new document holds nothing of the last one.
    if (shownTo !== null && shownTo !== session.user.id) {
      window.location.replace(location.href);
      await new Promise(() => undefined);
    }
    shownTo = session.user.id;
    keepStorageFor(deviceStorage(), session.user.id);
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
