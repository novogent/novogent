import { usePasswordForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { useToast } from "@novogent/ui-native/components/toast";
import { LockKeyhole } from "lucide-react-native";
import { View } from "react-native";

import { useAuthCalls, useNewSignIn } from "./queries";

/** The password: changed when the account has one, set as the fallback when it has none. */
export function PasswordSection({ email }: { email: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const reopen = useNewSignIn();
  const form = usePasswordForm(useAuthCalls(), (kind) => {
    toast({
      text: t(kind === "changed" ? "security.password.changed" : "security.password.saved"),
    });
    if (kind === "changed") reopen();
  });

  if (form.pending) return <ListSkeleton rows={1} />;

  return (
    <>
      <ListGroup title={t("security.password.title")} footer={t("security.password.footer")}>
        <Row
          leading={<Tile icon={LockKeyhole} />}
          title={t("security.password.title")}
          detail={form.has ? t("security.password.isSet") : t("security.password.none")}
        />
        <Row
          testID="password-open"
          title={form.has ? t("security.password.change") : t("security.password.setUp")}
          opens
          onPress={form.show}
        />
      </ListGroup>
      <Sheet
        open={form.open}
        onClose={form.close}
        title={form.has ? t("security.password.change") : t("security.password.setUp")}
        footer={
          <Button
            testID="password-save"
            variant="primary"
            size="lg"
            disabled={!form.ready}
            busy={form.saving}
            onPress={form.submit}
          >
            {form.saving ? t("security.password.saving") : t("security.password.save")}
          </Button>
        }
      >
        <View className="gap-4 px-5 pt-1">
          <Field
            label={t("auth.email")}
            value={email}
            editable={false}
            autoComplete="username"
            textContentType="username"
          />
          {form.has ? (
            <Field
              label={t("security.password.current")}
              error={form.currentProblem ?? undefined}
              value={form.current}
              onChangeText={form.setCurrent}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
            />
          ) : null}
          <Field
            label={t("security.password.new")}
            error={form.nextProblem ?? undefined}
            value={form.next}
            onChangeText={form.setNext}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            submitBehavior="submit"
            onSubmitEditing={form.submit}
          />
        </View>
      </Sheet>
    </>
  );
}
