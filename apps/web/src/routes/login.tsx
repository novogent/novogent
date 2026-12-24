import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { isDefinedError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";

import { AuthForm } from "@/components/auth-form";
import Loader from "@/components/loader";
import { DesktopSignedOut } from "@/lib/desktop";
import { errorKey } from "@novogent/core/queries";
import { returnTo, sessionQuery } from "@/lib/session";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/login")({
  // `invite` carries an invitation link's token and `redirect` the page a signed-in visit asked
  // for; anything unusable is dropped, not an error page. A plain check rather than zod: route
  // options load with the app shell, the component later.
  validateSearch: (search: Record<string, unknown>): { invite?: string; redirect?: string } => {
    const invite =
      typeof search.invite === "string" && search.invite.length <= 200 ? search.invite : undefined;
    return { invite, redirect: returnTo(search.redirect) };
  },
  component: () => (
    <>
      <DesktopSignedOut />
      <LoginScreen />
    </>
  ),
});

/**
 * The owner code the installer's link carries after `#owner=`. A fragment never reaches the server
 * or a proxy's log; it is read once and taken out of the address, so history does not keep it.
 */
function useOwnerCodeFromLink(): string | undefined {
  const [code] = useState(() => {
    const found = /(?:^#|&)owner=([^&]{1,100})/.exec(window.location.hash)?.[1];
    return found ? decodeURIComponent(found) : undefined;
  });
  useEffect(() => {
    if (!code) return;
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", `${pathname}${search}`);
  }, [code]);
  return code;
}

function LoginScreen() {
  const { invite, redirect } = Route.useSearch();
  const ownerCode = useOwnerCodeFromLink();
  const navigate = useNavigate();
  const status = useQuery({
    ...orpc.access.status.queryOptions(),
    enabled: !invite,
    meta: { ownErrorState: true },
  });
  // A session that still holds, once the server answers, opens the page that was asked for. The
  // question keeps going while the server is away; before the first account no one is signed in.
  const session = useQuery({
    ...sessionQuery,
    enabled: !invite && status.data?.signUp !== "owner",
    retry: true,
  });
  // Only an answer fetched here counts: a cached one may predate a sign-out.
  const signedIn = session.isFetchedAfterMount && session.data != null;
  useEffect(() => {
    if (signedIn) void navigate({ href: redirect ?? "/", replace: true });
  }, [signedIn, redirect, navigate]);

  if (invite) return <InvitedSignUp token={invite} next={redirect} />;
  const firstAnswer = session.fetchStatus === "fetching" && !session.isFetchedAfterMount;
  if (signedIn || status.isPending || (firstAnswer && session.failureCount === 0))
    return <Loader />;
  if (status.isError) return <Unreachable onRetry={() => void status.refetch()} />;
  // Keyed by mode, so a change of mode starts with empty fields.
  const mode = status.data.signUp === "owner" ? "owner" : "sign-in";
  return (
    <AuthForm
      key={mode}
      mode={mode}
      next={redirect}
      ownerCodeNeeded={status.data.ownerCode}
      {...(ownerCode ? { ownerCodeFromLink: ownerCode } : {})}
    />
  );
}

/** The sign-up an invitation link opens, after the server confirms the link still works. */
function InvitedSignUp({ token, next }: { token: string; next: string | undefined }) {
  const { t } = useTranslation();
  const check = useQuery({
    ...orpc.invitations.check.queryOptions({ input: { token } }),
    retry: false,
    meta: { ownErrorState: true },
  });

  if (check.isPending) return <Loader />;
  if (check.isError) {
    if (!isDefinedError(check.error)) return <Unreachable onRetry={() => void check.refetch()} />;
    return (
      <Notice message={t(errorKey(check.error.code))}>
        <Link to="/login" search={{}} className={buttonVariants()}>
          {t("auth.toSignIn")}
        </Link>
      </Notice>
    );
  }
  return <AuthForm mode="invited" invitation={token} next={next} />;
}

function Unreachable({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice message={t("auth.unreachable")}>
      <Button onClick={onRetry}>{t("common.retry")}</Button>
    </Notice>
  );
}

function Notice({ message, children }: { message: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-pane w-full max-w-sm flex-col justify-center px-5 py-12">
      <h1 className="text-footnote font-semibold text-ink-2">{t("app.name")}</h1>
      <p role="alert" className="mt-2 text-title">
        {message}
      </p>
      <div className="mt-6">{children}</div>
    </main>
  );
}
