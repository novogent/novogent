import { AuthRefusal, type GivenCode, useCodeStep } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { KeyRound } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { useSession } from "@/lib/session";
import { CodeForm } from "@/components/code-form";
import {
  finishSignIn,
  type HalfSignIn,
  isHalf,
  type SignInProblem,
  signInWithBrowser,
  signInWithPassword,
} from "@/lib/sign-in";

import { signInAgain, useNewSignIn } from "./queries";

/**
 * Asks the person to sign in again, in place, before they manage passkeys, the password and
 * devices: the server allows those only for a recent sign-in. The new sign-in replaces the old one.
 */
export function ConfirmIdentity({
  email,
  onConfirmed,
}: {
  email: string;
  onConfirmed?: () => void;
}) {
  const { t } = useTranslation();
  const { workspace, person } = useSession();
  const reopen = useNewSignIn();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"browser" | "password">();
  const [code, setCode] = useState<string>();
  const [problem, setProblem] = useState<SignInProblem | "other">();
  const [half, setHalf] = useState<HalfSignIn>();
  const [ended, setEnded] = useState<string>();
  const wait = useRef<AbortController>(null);
  useEffect(() => () => wait.current?.abort(), []);

  const confirmed = () => {
    setPassword("");
    onConfirmed?.();
    reopen();
  };
  const step = useCodeStep({
    verify: async (given: GivenCode) => {
      if (!half) return;
      const failed = await signInAgain(workspace, person.id, async () => {
        await finishSignIn(workspace, half, given);
        return null;
      });
      if (failed) throw new AuthRefusal(undefined);
    },
    onDone: confirmed,
    onEnded: (reason) => {
      setHalf(undefined);
      setEnded(t(reason));
    },
  });

  const run = async (way: "browser" | "password") => {
    if (busy) return;
    const left = new AbortController();
    wait.current = left;
    setBusy(way);
    setProblem(undefined);
    setEnded(undefined);
    const failed = await signInAgain(workspace, person.id, () =>
      way === "browser"
        ? signInWithBrowser(workspace, setCode, left.signal)
        : signInWithPassword(workspace, { email, password }),
    );
    if (left.signal.aborted) return;
    setBusy(undefined);
    setCode(undefined);
    if (isHalf(failed)) {
      setPassword("");
      setHalf(failed);
    } else if (failed) setProblem(failed);
    else confirmed();
  };
  const failure =
    problem === "other"
      ? t("phone.settings.otherPerson")
      : problem === "wrongPassword"
        ? t("errors.wrongPassword")
        : problem
          ? t(`phone.signIn.${problem}`)
          : ended;

  return (
    <Card className="gap-4 p-5">
      <View className="gap-1">
        <Text strong accessibilityRole="header">
          {t("security.confirm.title")}
        </Text>
        <Text size="subhead" tone="ink-2">
          {t(
            half
              ? step.backup
                ? "auth.code.backupBody"
                : "auth.code.body"
              : code === undefined
                ? "security.confirm.body"
                : "phone.signIn.waiting",
          )}
        </Text>
      </View>
      {half ? (
        <CodeForm step={step} signIn />
      ) : code === undefined ? (
        <>
          <Button
            testID="confirm-browser"
            variant="primary"
            size="lg"
            icon={KeyRound}
            busy={busy === "browser"}
            disabled={busy !== undefined}
            onPress={() => void run("browser")}
          >
            {t("security.confirm.passkey")}
          </Button>
          <Field
            testID="confirm-password"
            label={t("security.confirm.password")}
            error={failure}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            submitBehavior="submit"
            onSubmitEditing={() => {
              if (password) void run("password");
            }}
          />
          <Button
            testID="confirm-submit"
            size="lg"
            busy={busy === "password"}
            disabled={busy !== undefined || !password}
            onPress={() => void run("password")}
          >
            {busy === "password" ? t("security.confirm.working") : t("security.confirm.submit")}
          </Button>
        </>
      ) : (
        <>
          <Text size="figure" selectable className="text-center">
            {`${code.slice(0, 4)}-${code.slice(4)}`}
          </Text>
          <Button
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
      )}
    </Card>
  );
}
