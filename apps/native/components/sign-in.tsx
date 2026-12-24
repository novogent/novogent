import { type errorKey, useCodeStep } from "@novogent/core/queries";
import { hostOf } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Text } from "@novogent/ui-native/components/text";
import { KeyRound } from "lucide-react-native";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { TextInput } from "react-native";

import { CodeForm } from "@/components/code-form";
import { StartPage } from "@/components/start-page";
import {
  finishSignIn,
  type HalfSignIn,
  isHalf,
  type SignInProblem,
  signInWithBrowser,
  signInWithPassword,
} from "@/lib/sign-in";
import type { Workspace } from "@/lib/workspaces";

/** The ways into a workspace: the phone's browser, where passkeys are, or a password. */
export function SignIn({
  workspace,
  invitation,
  onSignedIn,
  onBack,
  foot,
}: {
  workspace: Workspace;
  /** The token of the link the person was invited with; they make their account in the browser. */
  invitation?: string;
  onSignedIn: () => void;
  /** To the workspaces of this phone. */
  onBack: () => void;
  foot: ReactNode;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"browser" | "password">();
  const [code, setCode] = useState<string>();
  const [problem, setProblem] = useState<Exclude<SignInProblem, "accountClosed">>();
  const [half, setHalf] = useState<HalfSignIn>();
  /** Why the server wants the password again. */
  const [ended, setEnded] = useState<ReturnType<typeof errorKey>>();
  const wait = useRef<AbortController>(null);
  const secret = useRef<TextInput>(null);
  useEffect(() => () => wait.current?.abort(), []);

  const settle = (failed: SignInProblem | HalfSignIn | null) => {
    setBusy(undefined);
    setCode(undefined);
    if (isHalf(failed)) {
      setPassword("");
      setHalf(failed);
    } else if (failed === "accountClosed") setEnded("errors.accountClosed");
    else if (failed) setProblem(failed);
    else onSignedIn();
  };
  const withBrowser = async () => {
    const left = new AbortController();
    wait.current = left;
    setBusy("browser");
    setProblem(undefined);
    const failed = await signInWithBrowser(workspace, setCode, left.signal, invitation);
    if (!left.signal.aborted) settle(failed);
  };
  const withPassword = async () => {
    if (busy || !email || !password) return;
    setBusy("password");
    setProblem(undefined);
    setEnded(undefined);
    settle(await signInWithPassword(workspace, { email: email.trim(), password }));
  };

  if (half)
    return (
      <CodeScreen
        workspace={workspace}
        half={half}
        onSignedIn={onSignedIn}
        onBack={(reason) => {
          setHalf(undefined);
          setEnded(reason);
        }}
      />
    );
  if (code !== undefined)
    return (
      <StartPage
        title={t("desktopSignIn.waitingTitle")}
        intro={t("phone.signIn.waiting")}
        backId="cancel"
        onBack={() => {
          wait.current?.abort();
          setBusy(undefined);
          setCode(undefined);
        }}
      >
        <Text testID="code" size="figure" selectable className="text-center">
          {`${code.slice(0, 4)}-${code.slice(4)}`}
        </Text>
      </StartPage>
    );
  const browser = (
    <Button
      testID="browser"
      variant="primary"
      size="lg"
      icon={KeyRound}
      busy={busy === "browser"}
      disabled={busy !== undefined}
      onPress={() => void withBrowser()}
    >
      {t("desktopSignIn.withBrowser")}
    </Button>
  );
  if (invitation)
    return (
      <StartPage
        title={t("auth.invitedTitle")}
        titleId="invited"
        intro={t("auth.invitedIntro")}
        onBack={onBack}
        backId="another"
        foot={foot}
      >
        {problem ? (
          <Text testID="problem" tone="danger" accessibilityRole="alert">
            {t(`phone.signIn.${problem}`)}
          </Text>
        ) : null}
        {browser}
      </StartPage>
    );
  return (
    <StartPage
      title={t("phone.signIn.title", { host: hostOf(workspace.origin) })}
      titleId="sign-in"
      intro={t("auth.signInHint")}
      onBack={onBack}
      backId="another"
      foot={foot}
    >
      {browser}
      <Text size="footnote" tone="ink-2" className="text-center">
        {t("auth.orPassword")}
      </Text>
      <Field
        testID="email"
        label={t("auth.email")}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        inputMode="email"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => secret.current?.focus()}
      />
      <Field
        ref={secret}
        testID="password"
        label={t("auth.password")}
        error={problem ? t(`phone.signIn.${problem}`) : ended && t(ended)}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        submitBehavior="submit"
        onSubmitEditing={() => void withPassword()}
      />
      <Button
        testID="with-password"
        size="lg"
        busy={busy === "password"}
        disabled={busy !== undefined || !email || !password}
        onPress={() => void withPassword()}
      >
        {t("auth.signInWithPassword")}
      </Button>
    </StartPage>
  );
}

/** The step after the password of an account with an authenticator app. */
function CodeScreen({
  workspace,
  half,
  onSignedIn,
  onBack,
}: {
  workspace: Workspace;
  half: HalfSignIn;
  onSignedIn: () => void;
  /** With a reason when the server wants the password again. */
  onBack: (reason?: ReturnType<typeof errorKey>) => void;
}) {
  const { t } = useTranslation();
  const step = useCodeStep({
    verify: (given) => finishSignIn(workspace, half, given),
    onDone: onSignedIn,
    onEnded: onBack,
  });
  return (
    <StartPage
      title={t(step.backup ? "auth.code.backupTitle" : "auth.code.title")}
      titleId="code-step"
      intro={t(step.backup ? "auth.code.backupBody" : "auth.code.body")}
      onBack={() => onBack()}
    >
      <CodeForm step={step} signIn />
    </StartPage>
  );
}
