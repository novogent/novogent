import { hostOf } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Text } from "@novogent/ui-native/components/text";
import { KeyRound } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { type TextInput, View } from "react-native";

import { type SignInProblem, signInWithBrowser, signInWithPassword } from "@/lib/sign-in";
import type { Workspace } from "@/lib/workspaces";

/** The ways into a workspace: the phone's browser, where passkeys are, or a password. */
export function SignIn({
  workspace,
  invitation,
  onSignedIn,
}: {
  workspace: Workspace;
  /** The token of the link the person was invited with; they make their account in the browser. */
  invitation?: string;
  onSignedIn: () => void;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"browser" | "password">();
  const [code, setCode] = useState<string>();
  const [problem, setProblem] = useState<SignInProblem>();
  const wait = useRef<AbortController>(null);
  const secret = useRef<TextInput>(null);
  useEffect(() => () => wait.current?.abort(), []);

  const settle = (failed: SignInProblem | null) => {
    setBusy(undefined);
    setCode(undefined);
    if (failed) setProblem(failed);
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
    settle(await signInWithPassword(workspace, { email: email.trim(), password }));
  };

  if (code !== undefined)
    return (
      <>
        <View className="gap-2">
          <Text accessibilityRole="header" size="large">
            {t("desktopSignIn.waitingTitle")}
          </Text>
          <Text tone="ink-2">{t("phone.signIn.waiting")}</Text>
        </View>
        <Text testID="code" size="figure" selectable className="text-center">
          {`${code.slice(0, 4)}-${code.slice(4)}`}
        </Text>
        <Button
          testID="cancel"
          size="lg"
          onPress={() => {
            wait.current?.abort();
            setBusy(undefined);
            setCode(undefined);
          }}
        >
          {t("desktopSignIn.cancel")}
        </Button>
      </>
    );
  if (invitation)
    return (
      <>
        <View className="gap-2">
          <Text testID="invited" accessibilityRole="header" size="large">
            {t("auth.invitedTitle")}
          </Text>
          <Text tone="ink-2">{t("auth.invitedIntro")}</Text>
        </View>
        {problem ? (
          <Text testID="problem" tone="danger" accessibilityRole="alert">
            {t(`phone.signIn.${problem}`)}
          </Text>
        ) : null}
        <Button
          testID="browser"
          variant="primary"
          size="lg"
          icon={KeyRound}
          busy={busy === "browser"}
          onPress={() => void withBrowser()}
        >
          {t("desktopSignIn.withBrowser")}
        </Button>
      </>
    );
  return (
    <>
      <View className="gap-2">
        <Text testID="sign-in" accessibilityRole="header" size="large">
          {t("phone.signIn.title", { host: hostOf(workspace.origin) })}
        </Text>
        <Text tone="ink-2">{t("auth.signInHint")}</Text>
      </View>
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
      <View className="gap-4">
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
          error={problem && t(`phone.signIn.${problem}`)}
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
      </View>
    </>
  );
}
