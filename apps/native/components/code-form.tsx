import { CODE_LENGTH, type useCodeStep } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";

/**
 * The field for an authenticator app's code. At a sign-in (`signIn`) it also takes a backup code.
 * It offers no "do not ask again": this phone keeps its sign-in, and nothing after it.
 */
export function CodeForm({
  step,
  signIn = false,
}: {
  step: ReturnType<typeof useCodeStep>;
  signIn?: boolean;
}) {
  const { t } = useTranslation();
  const { backup, busy } = step;
  return (
    <>
      <Field
        // Android changes a mounted field's keyboard only once it is focused again.
        key={backup ? "backup" : "app"}
        testID="authenticator-code"
        label={t(backup ? "auth.code.backupLabel" : "auth.code.label")}
        error={step.problem ? t(step.problem) : undefined}
        value={step.typed}
        onChangeText={step.type}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={backup ? "off" : "one-time-code"}
        textContentType={backup ? "none" : "oneTimeCode"}
        inputMode={backup ? "text" : "numeric"}
        maxLength={backup ? 20 : CODE_LENGTH * 2}
        returnKeyType="go"
        submitBehavior="submit"
        onSubmitEditing={step.submit}
      />
      <Button
        testID="code-submit"
        variant="primary"
        size="lg"
        busy={busy}
        disabled={!step.ready}
        onPress={step.submit}
      >
        {t(busy ? "auth.code.checking" : "auth.code.submit")}
      </Button>
      {signIn ? (
        <Button testID="code-kind" variant="quiet" disabled={busy} onPress={step.swap}>
          {t(backup ? "auth.code.useApp" : "auth.code.useBackup")}
        </Button>
      ) : null}
    </>
  );
}
