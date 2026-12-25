import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import z from "zod";

import { CodeForm } from "@/components/code-form";
import { BrowserSignIn } from "@/components/desktop-sign-in";
import { SignInFrame } from "@/components/sign-in-frame";
import { asksForCode, authClient, replacePasskeyChallenges } from "@/lib/auth-client";
import type { DesktopBridge } from "@/lib/desktop";
import { verifySignInCode } from "@/components/security/queries";
import { errorCodeOf, errorKey, useCodeStep } from "@novogent/core/queries";
import {
  PASSKEY_CANCELLED,
  passkeyAutofillWorks,
  passkeysWorkHere,
  signUpWithPasskey,
} from "@/lib/passkeys";

/**
 * `owner` is the installation's first account, `invited` an account through an invitation link;
 * once the first account exists, a visitor without a link can only sign in.
 */
export type AuthMode = "sign-in" | "owner" | "invited";

/** The part of a form field the inputs read: what the form library's field passes in. */
interface FieldLike {
  name: string;
  state: { value: string; meta: { errors: ReadonlyArray<{ message?: string } | undefined> } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
}

function AuthField({
  field,
  label,
  type,
  autoComplete,
  hint,
}: {
  field: FieldLike;
  label: string;
  type: string;
  autoComplete: string;
  hint?: string;
}) {
  const error = field.state.meta.errors.find((each) => each?.message)?.message;
  return (
    <Field id={field.name} label={label} hint={hint} error={error ?? null}>
      {({ id, describedBy, invalid }) => (
        <Input
          id={id}
          name={field.name}
          type={type}
          autoComplete={autoComplete}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => field.handleChange(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
}

const copy = {
  "sign-in": { title: "auth.welcomeBack", intro: null },
  owner: { title: "auth.ownerTitle", intro: "auth.ownerIntro" },
  invited: { title: "auth.invitedTitle", intro: "auth.invitedIntro" },
} as const;

/** A refusal, shown beside the control that met it: the passkey button or the form. */
interface Failure {
  key: ReturnType<typeof errorKey>;
  at: "passkey" | "form";
}

function FailureNote({ failure }: { failure: Failure }) {
  const { t } = useTranslation();
  return (
    <p
      role="alert"
      // The catalog key, so a spec can tell one refusal from another in either language.
      data-error={failure.key}
      className="rounded-xl bg-danger-soft px-4 py-3 text-subhead text-pretty"
    >
      {t(failure.key)}
    </p>
  );
}

/**
 * Sign-in, the first account's sign-up, or a sign-up through an invitation. A passkey is the
 * main way in wherever the page can use one, and in the desktop app a sign-in through the
 * person's browser; a password is the fallback. `onSignedIn` keeps the person on the page,
 * `next` is the in-app address a sign-in opens instead of the home, `intro` says why it asks, and
 * `notice` stands above the form and `foot` under it. An account with an authenticator app is asked for its code next.
 */
export function AuthForm({
  mode,
  invitation,
  ownerCodeNeeded,
  ownerCodeFromLink,
  intro,
  notice,
  next,
  foot,
  onBack,
  onSignedIn,
}: {
  mode: AuthMode;
  invitation?: string;
  /** The installation's first account needs the owner code the installer printed. */
  ownerCodeNeeded?: boolean;
  /** The owner code the installer's link carried, sent without asking unless it is refused. */
  ownerCodeFromLink?: string;
  intro?: string;
  notice?: ReactNode;
  next?: string;
  foot?: ReactNode;
  onBack?: () => void;
  onSignedIn?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [passkeys] = useState(passkeysWorkHere);
  // Read here rather than through lib/desktop, which would bring the frame's desktop hooks along.
  const [desktop] = useState<Pick<DesktopBridge, "openInBrowser"> | undefined>(
    () => window.novogentDesktop,
  );
  // Where passkeys work, a sign-up asks for a password only when the person chooses one.
  const [usePassword, setUsePassword] = useState(!passkeys);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const signUp = mode !== "sign-in";
  const browserWay = !signUp && desktop !== undefined;
  // A way in above the form makes the password the second choice.
  const passwordSecond = (!signUp && passkeys) || browserWay;
  const text = copy[mode];

  const finish = async () => {
    // Everything cached so far was read without this account's session.
    queryClient.clear();
    if (onSignedIn) {
      onSignedIn();
      return;
    }
    // The installation's first account is welcomed and set up; everyone else goes on.
    if (mode === "owner") await navigate({ to: "/welcome", replace: true });
    else await navigate({ href: next ?? "/", replace: true });
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Once the server refuses the link's owner code, the form asks for it and keeps asking.
  const [ownerCodeRefused, setOwnerCodeRefused] = useState(false);
  const fail = (code: string | undefined, at: Failure["at"] = "form") => {
    if (code === "OWNER_CODE_INVALID") setOwnerCodeRefused(true);
    setFailure({ key: errorKey(code), at });
  };

  // Once the button is pressed, the email field's passkey offer neither starts nor wins the challenge.
  const prompted = useRef(false);
  const signInWithPasskey = async () => {
    setFailure(null);
    setPasskeyBusy(true);
    prompted.current = true;
    await replacePasskeyChallenges();
    const { error } = await authClient.signIn.passkey();
    setPasskeyBusy(false);
    if (error) fail(errorCodeOf(error), "passkey");
    else await finish();
  };

  // The email field offers the passkeys saved for this site while the person types.
  useEffect(() => {
    if (signUp) return;
    let live = true;
    void passkeyAutofillWorks().then(async (works) => {
      if (!works || !live || prompted.current) return;
      const { error } = await authClient.signIn.passkey({ autoFill: true });
      if (!live) return;
      if (!error) await finishRef.current();
      else if (!prompted.current && !PASSKEY_CANCELLED.has(errorCodeOf(error) ?? ""))
        setFailure({ key: errorKey(errorCodeOf(error)), at: "passkey" });
    });
    return () => {
      live = false;
    };
  }, [signUp]);

  const email = z.email(t("auth.invalidEmail"));
  const password = z.string().min(8, t("auth.shortPassword"));
  const name = z.string().trim().min(2, t("auth.shortName"));
  const askOwnerCode =
    mode === "owner" && ownerCodeNeeded === true && (!ownerCodeFromLink || ownerCodeRefused);
  const form = useForm({
    defaultValues: { name: "", email: "", password: "", ownerCode: ownerCodeFromLink ?? "" },
    onSubmit: async ({ value }) => {
      setFailure(null);
      const ownerCode = mode === "owner" ? value.ownerCode.trim() : "";
      const proof = {
        ...(invitation ? { invitation } : {}),
        ...(ownerCode ? { ownerCode } : {}),
      };
      if (signUp && !usePassword) {
        const code = await signUpWithPasskey({
          name: value.name.trim(),
          email: value.email,
          ...proof,
        });
        if (code) fail(code);
        else await finish();
        return;
      }
      const { data, error } = signUp
        ? await authClient.signUp.email({
            name: value.name,
            email: value.email,
            password: value.password,
            ...proof,
          })
        : await authClient.signIn.email({ email: value.email, password: value.password });
      if (error) fail(errorCodeOf(error));
      else if (asksForCode(data)) setAskCode(true);
      else await finish();
    },
    // The first field to correct takes the focus, once its message is drawn.
    onSubmitInvalid: () => {
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus(),
      );
    },
    validators: {
      onSubmit: z.object({
        name: signUp ? name : z.string(),
        email,
        password: usePassword || !signUp ? password : z.string(),
        ownerCode: askOwnerCode ? z.string().trim().min(1, t("auth.ownerCodeMissing")) : z.string(),
      }),
    },
  });

  const emailAutoComplete = !signUp && passkeys ? "email webauthn" : "email";
  const passwordField = (
    <form.Field name="password">
      {(field) => (
        <AuthField
          field={field}
          label={t("auth.password")}
          type="password"
          autoComplete={signUp ? "new-password" : "current-password"}
        />
      )}
    </form.Field>
  );

  if (askCode)
    return (
      <CodeScreen
        onDone={finish}
        onBack={(problem) => {
          form.setFieldValue("password", "");
          setFailure(problem ? { key: problem, at: "form" } : null);
          setAskCode(false);
        }}
      />
    );

  return (
    <SignInFrame
      title={t(text.title)}
      intro={intro ?? (text.intro && t(text.intro))}
      onBack={onBack}
      foot={
        <>
          {signUp && !passkeys ? (
            <p className="text-center text-footnote text-pretty text-ink-2">
              {t("auth.passkeyNotHere")}
            </p>
          ) : null}
          {!signUp ? (
            <p className="text-center text-footnote text-pretty text-ink-2">
              {t("auth.signInHint")}
            </p>
          ) : null}
          {foot}
        </>
      }
    >
      {notice}
      {!signUp && passkeys ? (
        <div className="space-y-4">
          <Button
            variant="primary"
            size="lg"
            name="passkey"
            onClick={() => void signInWithPasskey()}
            busy={passkeyBusy}
            icon={<KeyRound aria-hidden />}
          >
            {passkeyBusy ? t("auth.passkeyWaiting") : t("auth.signInWithPasskey")}
          </Button>
          {failure?.at === "passkey" ? <FailureNote failure={failure} /> : null}
        </div>
      ) : null}
      {browserWay ? <BrowserSignIn bridge={desktop} onSignedIn={finish} /> : null}
      {passwordSecond ? (
        <p className="my-5 flex items-center gap-3 text-footnote text-ink-2">
          <span aria-hidden className="h-px flex-1 bg-line" />
          {t("auth.orPassword")}
          <span aria-hidden className="h-px flex-1 bg-line" />
        </p>
      ) : null}

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
        className="space-y-4"
      >
        {askOwnerCode ? (
          <form.Field name="ownerCode">
            {(field) => (
              <AuthField
                field={field}
                label={t("auth.ownerCode")}
                type="text"
                autoComplete="off"
                hint={t("auth.ownerCodeHint")}
              />
            )}
          </form.Field>
        ) : null}
        {signUp ? (
          <form.Field name="name">
            {(field) => (
              <AuthField field={field} label={t("auth.name")} type="text" autoComplete="name" />
            )}
          </form.Field>
        ) : null}
        <form.Field name="email">
          {(field) => (
            <AuthField
              field={field}
              label={t("auth.email")}
              type="email"
              autoComplete={emailAutoComplete}
            />
          )}
        </form.Field>
        {!signUp || usePassword ? passwordField : null}

        {failure?.at === "form" ? <FailureNote failure={failure} /> : null}

        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              type="submit"
              variant={passwordSecond ? "secondary" : "primary"}
              size="lg"
              busy={isSubmitting}
              icon={signUp && !usePassword ? <KeyRound aria-hidden /> : undefined}
              className="mt-2"
            >
              {isSubmitting
                ? t(signUp && !usePassword ? "auth.passkeyWaiting" : "auth.submitting")
                : t(submitLabel(signUp, usePassword, passwordSecond))}
            </Button>
          )}
        </form.Subscribe>
      </form>

      {signUp && passkeys ? (
        <Button
          variant="quiet"
          name="method"
          onClick={() => {
            setFailure(null);
            setUsePassword((current) => !current);
          }}
          className="mx-auto mt-4 flex"
        >
          {t(usePassword ? "auth.usePasskeyInstead" : "auth.usePasswordInstead")}
        </Button>
      ) : null}
    </SignInFrame>
  );
}

/** The step after the password of an account with an authenticator app. */
function CodeScreen({
  onDone,
  onBack,
}: {
  onDone: () => Promise<void>;
  /** With a problem when the server wants the password again. */
  onBack: (problem?: ReturnType<typeof errorKey>) => void;
}) {
  const { t } = useTranslation();
  const step = useCodeStep({ verify: verifySignInCode, onDone, onEnded: onBack });
  return (
    <SignInFrame
      title={t(step.backup ? "auth.code.backupTitle" : "auth.code.title")}
      intro={t(step.backup ? "auth.code.backupBody" : "auth.code.body")}
      onBack={() => onBack()}
    >
      <CodeForm step={step} signIn />
    </SignInFrame>
  );
}

function submitLabel(signUp: boolean, usePassword: boolean, passwordSecond: boolean) {
  if (!signUp) return passwordSecond ? "auth.signInWithPassword" : "auth.signIn";
  return usePassword ? "auth.createAccountWithPassword" : "auth.createAccountWithPasskey";
}
