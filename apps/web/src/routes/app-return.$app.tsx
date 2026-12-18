import type { SignInReturn } from "@novogent/api/schemas/apps";
import { appName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { ORPCError } from "@orpc/client";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { client } from "@/utils/orpc";

type Search = { code?: string; state?: string; error?: string; iss?: string };

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.length > 0 && value.length <= max ? value : undefined;

/**
 * Where an app sends the browser back after its sign-in. The page hands the answer to Novogent's
 * server, which forwards it to Hermes only for a sign-in this signed-in person started, then says
 * how it went and closes the tab it was opened in.
 */
export const Route = createFileRoute("/app-return/$app")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const code = text(search.code, 4096);
    const state = text(search.state, 2048);
    const error = text(search.error, 512);
    const iss = text(search.iss, 2048);
    return { code, state, error, iss };
  },
  component: AppReturnScreen,
});

type Outcome = SignInReturn | "signed-out" | "denied";

// A return is handed over once: React may run the effect twice, and a second hand-off of the same
// one-time code would read as "already used".
const handed = new Map<string, Promise<Outcome>>();

function handOver(app: string, search: Search): Promise<Outcome> {
  const state = search.state ?? "";
  let pending = handed.get(state);
  if (!pending) {
    pending = client.apps
      .finishSignIn({
        app,
        state,
        ...(search.code ? { code: search.code } : {}),
        ...(search.error ? { error: search.error } : {}),
        ...(search.iss ? { iss: search.iss } : {}),
      })
      .then(({ result }): Outcome => (search.error && result !== "expired" ? "denied" : result))
      .catch((error: unknown): Outcome =>
        error instanceof ORPCError && error.code === "UNAUTHORIZED" ? "signed-out" : "failed",
      );
    handed.set(state, pending);
  }
  return pending;
}

function AppReturnScreen() {
  const { app } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { t } = useTranslation();
  // Read once: the address loses its query below, and the hand-off must not see that as a new one.
  const [given] = useState(search);
  const [outcome, setOutcome] = useState<Outcome | null>(given.state ? null : "expired");
  const label = appName(app);

  useEffect(() => {
    if (!given.state) return;
    let live = true;
    void handOver(app, given).then((result) => {
      if (live) setOutcome(result);
    });
    return () => {
      live = false;
    };
  }, [app, given]);

  // The one-time code leaves the address bar and the history as soon as the page has read it.
  useEffect(() => {
    if (given.state) void navigate({ search: {}, replace: true });
  }, [given, navigate]);

  useEffect(() => {
    if (outcome !== "received" && outcome !== "used") return;
    const timer = setTimeout(() => window.close(), 1500);
    return () => clearTimeout(timer);
  }, [outcome]);

  const message =
    outcome === null
      ? t("apps.return.finishing")
      : outcome === "signed-out"
        ? t("apps.return.signedOut", { app: label })
        : outcome === "denied"
          ? t("apps.return.denied", { app: label })
          : t(`apps.return.${outcome}`, { app: label });

  return (
    <main className="flex min-h-pane flex-col items-center justify-center gap-5 bg-bg px-5 text-center">
      <h1 className="sr-only">{t("apps.return.title")}</h1>
      <p
        className="max-w-90 text-body"
        role={outcome === "failed" ? "alert" : "status"}
        aria-busy={outcome === null}
      >
        {message}
      </p>
      {outcome !== null ? (
        <Link to={outcome === "signed-out" ? "/login" : "/"} className={buttonVariants()}>
          {t("apps.return.goBack")}
        </Link>
      ) : null}
    </main>
  );
}
