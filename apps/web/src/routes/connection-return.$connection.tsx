import {
  appReturnLink,
  connectionName,
  finishSignIn,
  SIGN_IN_OUTCOME_KEYS,
  signInAnswer,
  type SignInOutcome,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { client } from "@/utils/orpc";

/** An iPad's browser calls itself a Mac, which has no touch screen. */
const onPhone = () =>
  /Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * Where a connection's service sends the browser back after its sign-in. The page hands the answer
 * to Novogent's server, which forwards it to Hermes only for a sign-in this signed-in person
 * started, then says how it went and closes the tab it was opened in.
 */
export const Route = createFileRoute("/connection-return/$connection")({
  validateSearch: signInAnswer,
  component: ConnectionReturnScreen,
});

function ConnectionReturnScreen() {
  const { connection } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { t } = useTranslation();
  // Read once: the address loses its query below, and the hand-off must not see that as a new one.
  const [given] = useState(search);
  const [outcome, setOutcome] = useState<SignInOutcome | null>(given.state ? null : "expired");
  const label = connectionName(connection);

  useEffect(() => {
    if (!given.state) return;
    let live = true;
    void finishSignIn(client, connection, given).then((result) => {
      if (live) setOutcome(result);
    });
    return () => {
      live = false;
    };
  }, [connection, given]);

  // The one-time code leaves the address bar and the history as soon as the page has read it.
  useEffect(() => {
    if (given.state) void navigate({ search: {}, replace: true });
  }, [given, navigate]);

  useEffect(() => {
    if (outcome !== "received" && outcome !== "used") return;
    const timer = setTimeout(() => window.close(), 1500);
    return () => clearTimeout(timer);
  }, [outcome]);

  // The phone app opens a sign-in in the phone's browser, which the app's person is not signed in
  // to; the app takes the answer from here.
  const toApp =
    given.state && onPhone() && (outcome === "signed-out" || outcome === "refused")
      ? appReturnLink(connection, given)
      : null;
  useEffect(() => {
    if (toApp) window.location.assign(toApp);
  }, [toApp]);

  const message = toApp
    ? t("phone.abilities.toApp", { service: label })
    : outcome === null
      ? t("connections.return.finishing")
      : t(SIGN_IN_OUTCOME_KEYS[outcome], { service: label });

  return (
    <main className="flex min-h-pane flex-col items-center justify-center gap-5 bg-bg px-5 text-center">
      <h1 className="sr-only">{t("connections.return.title")}</h1>
      <p
        className="max-w-90 text-body"
        role={outcome === "failed" ? "alert" : "status"}
        aria-busy={outcome === null}
      >
        {message}
      </p>
      {toApp ? (
        <a href={toApp} className={buttonVariants({ variant: "primary" })}>
          {t("phone.abilities.openApp")}
        </a>
      ) : outcome !== null ? (
        <Link to={outcome === "signed-out" ? "/login" : "/"} className={buttonVariants()}>
          {t("connections.return.goBack")}
        </Link>
      ) : null}
    </main>
  );
}
