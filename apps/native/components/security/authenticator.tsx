import {
  authenticatorIssuer,
  setupKeyOf,
  useAuthenticator,
  useCodeStep,
  useCompanyLook,
} from "@novogent/core/queries";
import { hostOf } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useToast } from "@novogent/ui-native/components/toast";
import { Copy, ExternalLink, Share, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { Linking, View } from "react-native";

import { useCopy } from "@/components/chat/use-copy";
import { CodeForm } from "@/components/code-form";
import { shareFile } from "@/components/settings/share-file";
import { useSession } from "@/lib/session";

import { useAuthCalls, useNewSignIn } from "./queries";

type Authenticator = ReturnType<typeof useAuthenticator>;

/** The authenticator app whose code follows the password: turned on, off, and its backup codes. */
export function AuthenticatorSection({ email }: { email: string }) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const look = useCompanyLook();
  const toast = useToast();
  const reopen = useNewSignIn();
  const app = useAuthenticator(useAuthCalls(), {
    issuer: authenticatorIssuer(look?.name || hostOf(workspace.origin)),
    onDone: (task) => {
      toast({
        text: t(
          task === "on"
            ? "security.authenticator.doneOn"
            : task === "off"
              ? "security.authenticator.doneOff"
              : "security.authenticator.doneCodes",
        ),
      });
      if (task !== "codes") reopen();
    },
  });

  if (app.pending) return <ListSkeleton rows={1} />;
  if (app.failed) return <LoadError message={t("security.loadFailed")} onRetry={app.retry} />;

  return (
    <>
      <ListGroup
        title={t("security.authenticator.title")}
        footer={t(
          app.on || app.hasPassword
            ? "security.authenticator.footer"
            : "security.authenticator.needsPassword",
        )}
      >
        <Row
          testID="authenticator"
          leading={<Tile icon={ShieldCheck} />}
          title={t("security.authenticator.title")}
          detail={t(app.on ? "security.authenticator.on" : "security.authenticator.off")}
        />
        {app.on ? (
          <>
            <Row
              testID="authenticator-codes"
              title={t("security.authenticator.newCodes")}
              opens
              onPress={() => app.start("codes")}
            />
            <Row
              testID="authenticator-off"
              title={t("security.authenticator.turnOff")}
              opens
              onPress={() => app.start("off")}
            />
          </>
        ) : app.hasPassword ? (
          <Row
            testID="authenticator-on"
            title={t("security.authenticator.turnOn")}
            opens
            onPress={() => app.start("on")}
          />
        ) : null}
      </ListGroup>
      <Sheet
        open={app.task !== null}
        onClose={app.close}
        title={t(
          app.step === "codes"
            ? "security.authenticator.codesTitle"
            : app.step === "app"
              ? "security.authenticator.appTitle"
              : "security.authenticator.title",
        )}
      >
        <View className="gap-4 px-5 pt-1 pb-2">
          {app.step === "password" ? (
            <PasswordStep app={app} email={email} />
          ) : app.step === "codes" ? (
            <BackupCodesStep app={app} />
          ) : (
            <AppStep app={app} />
          )}
        </View>
      </Sheet>
    </>
  );
}

function PasswordStep({ app, email }: { app: Authenticator; email: string }) {
  const { t } = useTranslation();
  return (
    <>
      <Field
        label={t("auth.email")}
        value={email}
        editable={false}
        autoComplete="username"
        textContentType="username"
      />
      <Field
        testID="authenticator-password"
        label={t("security.authenticator.password")}
        error={app.problem ? t(app.problem) : undefined}
        value={app.password}
        onChangeText={app.setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        submitBehavior="submit"
        onSubmitEditing={app.submit}
      />
      <Button
        testID="authenticator-continue"
        variant="primary"
        size="lg"
        disabled={!app.password}
        busy={app.busy}
        onPress={app.submit}
      >
        {t(
          app.task === "off" ? "security.authenticator.turnOff" : "security.authenticator.continue",
        )}
      </Button>
    </>
  );
}

function BackupCodesStep({ app }: { app: Authenticator }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const text = app.backupCodes.join("\n");
  return (
    <>
      <Text size="subhead" tone="ink-2">
        {t("security.authenticator.codesBody")}
      </Text>
      {app.task === "codes" ? (
        <Text size="subhead">{t("security.authenticator.codesReplace")}</Text>
      ) : null}
      <View className="flex-row flex-wrap rounded-xl bg-fill-1 px-2 py-2">
        {app.backupCodes.map((code) => (
          <Text key={code} selectable className="w-1/2 py-1 text-center">
            {code}
          </Text>
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button icon={Copy} onPress={() => void copy(text)}>
          {t(copied ? "security.authenticator.copied" : "security.authenticator.copy")}
        </Button>
        <Button
          icon={Share}
          onPress={() =>
            void shareFile(`${t("security.authenticator.fileName")}.txt`, async (file) =>
              file.write(`${text}\n`),
            ).catch(() => undefined)
          }
        >
          {t("security.authenticator.share")}
        </Button>
      </View>
      <Button testID="codes-saved" variant="primary" size="lg" onPress={app.codesSaved}>
        {t("security.authenticator.saved")}
      </Button>
    </>
  );
}

function AppStep({ app }: { app: Authenticator }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const [noApp, setNoApp] = useState(false);
  const step = useCodeStep({ verify: app.verify, onDone: app.verified });
  const uri = app.uri ?? "";
  const key = setupKeyOf(uri);
  return (
    <>
      <Text size="subhead" tone="ink-2">
        {t("security.authenticator.appHere")}
      </Text>
      <Button
        testID="open-authenticator"
        size="lg"
        icon={ExternalLink}
        onPress={() => {
          setNoApp(false);
          Linking.openURL(uri).catch(() => setNoApp(true));
        }}
      >
        {t("security.authenticator.openApp")}
      </Button>
      {noApp ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert">
          {t("security.authenticator.noApp")}
        </Text>
      ) : null}
      <View className="items-center gap-2">
        <Text size="footnote" tone="ink-2">
          {t("security.authenticator.key")}
        </Text>
        <Text testID="setup-key" size="subhead" selectable className="text-center">
          {key}
        </Text>
        <Button size="sm" icon={Copy} onPress={() => void copy(key.replaceAll(" ", ""))}>
          {t(copied ? "security.authenticator.copied" : "security.authenticator.copyKey")}
        </Button>
      </View>
      <CodeForm step={step} />
    </>
  );
}
