import { DESKTOP_CLIENT_ID, PHONE_CLIENT_ID } from "@novogent/api/schemas/access";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";

import { AuthForm } from "@/components/auth-form";
import { formatUserCode } from "@/components/desktop-sign-in";
import Loader from "@/components/loader";
import { ConfirmIdentity } from "@/components/security/confirm-identity";
import { SignInFrame } from "@/components/sign-in-frame";
import { authClient } from "@/lib/auth-client";
import { errorCodeOf } from "@novogent/core/queries";

/** An app's sign-in code with its dash and spaces taken out, or nothing usable. */
const normalizeCode = (raw: string): string | null => {
  const code = raw.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z0-9]{4,16}$/.test(code) ? code : null;
};

export const Route = createFileRoute("/device")({
  // A plain check rather than zod, as on /login: route options load with the app shell.
  validateSearch: (search: Record<string, unknown>): { user_code?: string } => ({
    user_code:
      (typeof search.user_code === "string" ? normalizeCode(search.user_code) : null) ?? undefined,
  }),
  component: DeviceScreen,
});

/** What better-auth's device endpoints refuse with (RFC 8628 names), kept for the message. */
class DeviceRefusal extends Error {
  constructor(readonly code: string | undefined) {
    super(code ?? "device refusal");
  }
}

const refusalOf = (error: object): DeviceRefusal => {
  const code: unknown = Reflect.get(error, "error");
  return new DeviceRefusal(typeof code === "string" ? code : errorCodeOf(error));
};

type Outcome = "approved" | "denied" | "invalid" | "expired" | "used";

/** The apps whose sign-in this page approves. */
const APPS: ReadonlySet<unknown> = new Set([DESKTOP_CLIENT_ID, PHONE_CLIENT_ID]);

const OUTCOME = {
  approved: "desktopSignIn.approval.approved",
  denied: "desktopSignIn.approval.denied",
  invalid: "desktopSignIn.approval.invalid",
  expired: "desktopSignIn.approval.expired",
  used: "desktopSignIn.approval.used",
} as const;

/** The refusal as an outcome the person can act on, or null when it is worth a retry. */
const outcomeOf = (error: unknown): Outcome | null => {
  if (!(error instanceof DeviceRefusal)) return null;
  if (error.code === "expired_token") return "expired";
  if (error.code === "invalid_request") return "invalid";
  if (error.code === "access_denied") return "used";
  return null;
};

/**
 * Where an app's sign-in is approved, in the person's own browser: sign in first if
 * needed, compare the code with the one the app shows, then approve or decline it.
 */
function DeviceScreen() {
  const { t } = useTranslation();
  const session = authClient.useSession();
  const { user_code: userCode } = Route.useSearch();

  // Asked again without a session it counts as pending once more, which would drop a half-done
  // sign-in, so only the first answer is waited for.
  const [answered, setAnswered] = useState(false);
  if (!session.isPending && !answered) setAnswered(true);
  if (!answered && session.isPending) return <Loader />;
  if (!session.data) {
    return (
      <AuthForm
        mode="sign-in"
        intro={t("desktopSignIn.approval.signInFirst")}
        onSignedIn={() => void session.refetch()}
      />
    );
  }
  if (!userCode) return <EnterCode />;
  const { user, session: current } = session.data;
  return (
    <Approval
      key={userCode}
      userCode={userCode}
      name={user.name}
      email={user.email}
      token={current.token}
    />
  );
}

function Page({ intro, children }: { intro?: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <SignInFrame title={t("desktopSignIn.approval.title")} intro={intro}>
      <div className="space-y-4">{children}</div>
    </SignInFrame>
  );
}

function Approval({
  userCode,
  name,
  email,
  token,
}: {
  userCode: string;
  name: string;
  email: string;
  token: string;
}) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Reading the code while signed in ties it to this account, which approving requires.
  const check = useQuery({
    queryKey: ["device-sign-in", userCode],
    queryFn: async () => {
      const { data, error } = await authClient.device({ query: { user_code: userCode } });
      if (error) throw refusalOf(error);
      return data;
    },
    retry: false,
    meta: { ownErrorState: true },
  });
  const answer = useMutation({
    mutationFn: async (approve: boolean) => {
      const { error } = approve
        ? await authClient.device.approve({ userCode })
        : await authClient.device.deny({ userCode });
      if (error) throw refusalOf(error);
      return approve;
    },
    onSuccess: (approved) => setOutcome(approved ? "approved" : "denied"),
    onError: (error) => setOutcome(outcomeOf(error)),
  });

  if (check.isPending) return <Loader />;
  const settled =
    outcome ??
    (check.isError
      ? outcomeOf(check.error)
      : check.data.status === "approved"
        ? "approved"
        : check.data.status === "denied"
          ? "denied"
          : check.data.status !== "pending" || !APPS.has(check.data.client_id)
            ? "used"
            : null);

  if (settled) {
    return (
      <Page>
        <p
          role={settled === "approved" || settled === "denied" ? "status" : "alert"}
          data-outcome={settled}
          className="text-body text-pretty"
        >
          {t(OUTCOME[settled])}
        </p>
      </Page>
    );
  }
  // Approving gives the app a new sign-in, so it takes a recent one here; the person then
  // presses Approve again.
  if (answer.error instanceof DeviceRefusal && answer.error.code === "SESSION_NOT_FRESH")
    return (
      <Page>
        <ConfirmIdentity bare email={email} oldToken={token} onConfirmed={() => answer.reset()} />
      </Page>
    );
  if (check.isError || answer.isError) {
    return (
      <Page>
        <p role="alert" className="text-body text-pretty">
          {t("desktopSignIn.approval.loadFailed")}
        </p>
        <Button
          size="lg"
          onClick={() => {
            answer.reset();
            void check.refetch();
          }}
        >
          {t("common.retry")}
        </Button>
      </Page>
    );
  }

  return (
    <Page intro={t("desktopSignIn.approval.body", { name })}>
      <p className="py-2 text-center">
        <span className="sr-only">{t("desktopSignIn.code")} </span>
        <output id="device-code" className="font-mono text-title tracking-code tabular-nums">
          {formatUserCode(userCode)}
        </output>
      </p>
      <ApproveButton busy={answer.isPending} onApprove={() => answer.mutate(true)} />
      <Button
        size="lg"
        name="deny"
        disabled={answer.isPending}
        onClick={() => answer.mutate(false)}
      >
        {t("desktopSignIn.approval.deny")}
      </Button>
    </Page>
  );
}

/** How long the window is in front before Approve takes a press. */
const APPROVE_REST_MS = 1000;

/**
 * Approve, which takes no press in the first moment this window is in front: a click another page
 * asked for just before it opened or uncovered this one would otherwise land here. A window under
 * another one still counts as visible, so only its focus tells.
 */
function ApproveButton({ busy, onApprove }: { busy: boolean; onApprove: () => void }) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const rest = () => {
      clearTimeout(timer);
      setReady(false);
      if (!document.hidden && document.hasFocus())
        timer = setTimeout(() => setReady(true), APPROVE_REST_MS);
    };
    rest();
    document.addEventListener("visibilitychange", rest);
    window.addEventListener("focus", rest);
    window.addEventListener("blur", rest);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", rest);
      window.removeEventListener("focus", rest);
      window.removeEventListener("blur", rest);
    };
  }, []);
  return (
    <Button
      variant="primary"
      size="lg"
      name="approve"
      disabled={!ready}
      busy={busy}
      onClick={onApprove}
    >
      {busy ? t("desktopSignIn.approval.working") : t("desktopSignIn.approval.approve")}
    </Button>
  );
}

/** The page reached without a code: the person types the one the desktop app shows. */
function EnterCode() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const code = normalizeCode(typed);
  return (
    <Page>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (code) void navigate({ to: "/device", search: { user_code: code } });
        }}
      >
        <label htmlFor="user-code" className="block text-subhead font-medium">
          {t("desktopSignIn.approval.enterCode")}
        </label>
        <Input
          id="user-code"
          name="user_code"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          className="h-13 text-center font-mono text-title tracking-code uppercase"
        />
        <Button type="submit" variant="primary" size="lg" disabled={!code}>
          {t("desktopSignIn.approval.continue")}
        </Button>
      </form>
    </Page>
  );
}
