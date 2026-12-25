import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { isDefinedError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";

import { AuthForm } from "@/components/auth-form";
import Loader from "@/components/loader";
import { SignInFrame } from "@/components/sign-in-frame";
import { DesktopSignedOut } from "@/lib/desktop";
import { errorKey } from "@novogent/core/queries";
import { returnTo, sessionQuery } from "@/lib/session";
import { orpc } from "@/utils/orpc";

const Workspaces = lazy(() =>
  import("@/components/sign-in-workspaces").then((module) => ({
    default: module.SignInWorkspaces,
  })),
);

/** The desktop app's other workspaces, which a browser neither has nor downloads the list for. */
const otherWorkspaces = () =>
  "novogentDesktop" in window ? (
    <Suspense fallback={null}>
      <Workspaces />
    </Suspense>
  ) : null;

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
  const { dataFolder } = status.data;
  return (
    <AuthForm
      key={mode}
      mode={mode}
      notice={dataFolder ? <DataNotice lost={dataFolder === "lost"} /> : null}
      next={redirect}
      foot={otherWorkspaces()}
      ownerCodeNeeded={status.data.ownerCode}
      {...(ownerCode ? { ownerCodeFromLink: ownerCode } : {})}
    />
  );
}

/**
 * On a container, where a data folder that is not connected looks like a new installation, the
 * first account's page asks whether there was a company before.
 */
function DataNotice({ lost }: { lost: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      role="note"
      className="mb-5 space-y-2 rounded-xl bg-warning-soft px-4 py-3 text-subhead text-pretty text-ink"
    >
      {lost ? <p className="font-semibold">{t("auth.dataLost")}</p> : null}
      <p className={lost ? undefined : "font-semibold"}>{t("auth.dataMissing")}</p>
      <p>{t("auth.dataMissingCheck")}</p>
    </div>
  );
}

/** The sign-up an invitation link opens, after the server confirms the link still works. */
function InvitedSignUp({ token, next }: { token: string; next: string | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
  return (
    <AuthForm
      mode="invited"
      invitation={token}
      next={next}
      // Someone who has an account here already signs in instead.
      onBack={() => void navigate({ to: "/login", search: next ? { redirect: next } : {} })}
    />
  );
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
  return (
    <SignInFrame title={message} alert bare foot={otherWorkspaces()}>
      {children}
    </SignInFrame>
  );
}
