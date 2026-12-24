import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import type { ComputerView } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Copy, Monitor, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Text as NativeText, View } from "react-native";

import { MONO } from "@/components/chat/markdown";
import { useCopy } from "@/components/chat/use-copy";

import { Fold } from "./fold";

type SetupView = Extract<ComputerView, { kind: "needs-setup" | "setting-up" | "setup-failed" }>;

/**
 * Setting up computers on the server: what it installs and what it takes, then the install's
 * progress with its latest line, and at the end what to do when it could not finish. Only the
 * superadmin starts it; everyone else reads who can.
 */
export function ComputerSetup({
  view,
  name,
  starting,
  onStart,
  onCheck,
}: {
  view: SetupView;
  name: string;
  starting: boolean;
  onStart: () => void;
  onCheck: () => void;
}) {
  const { t } = useTranslation();
  if (view.kind === "setting-up")
    return (
      <Card className="gap-1 p-4">
        <View className="flex-row items-center gap-3">
          <Text
            strong
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            className="flex-1"
          >
            {view.asking ? t("computer.setup.asking") : t("computer.setup.running")}
          </Text>
          <ActivityIndicator />
        </View>
        <Text size="footnote" tone="ink-2">
          {t("computer.setup.runningHint")}
        </Text>
        {view.line ? <Code numberOfLines={1}>{view.line}</Code> : null}
      </Card>
    );

  if (view.kind === "setup-failed") {
    const body = !view.command
      ? t("computer.setup.failedPlain")
      : view.needsRoot
        ? t("computer.setup.failedRoot")
        : t("computer.setup.failed");
    return (
      <Card className="gap-3 p-4">
        <View accessibilityRole="alert" className="flex-row items-start gap-3">
          <Icon icon={TriangleAlert} size={20} tone="warning" />
          <View className="flex-1 gap-1">
            <Text strong>{t("computer.setup.failedTitle")}</Text>
            <Text size="footnote" tone="ink-2">
              {body}
            </Text>
          </View>
        </View>
        {view.command ? <CopyLine text={view.command} /> : null}
        {view.line ? (
          <View>
            <Text size="caption" tone="ink-2">
              {t("computer.setup.lastLine")}
            </Text>
            <Code>{view.line}</Code>
          </View>
        ) : null}
        <View className="gap-2">
          {view.canSetUp ? (
            <Button
              testID="computer-set-up"
              variant="primary"
              size="lg"
              busy={starting}
              onPress={onStart}
            >
              {t("computer.setup.tryAgain")}
            </Button>
          ) : null}
          <Button testID="computer-check-again" size="lg" onPress={onCheck}>
            {t("computer.setup.checkAgain")}
          </Button>
        </View>
      </Card>
    );
  }

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-start gap-3">
        <Tile icon={Monitor} />
        <View className="flex-1 gap-1">
          <Text strong accessibilityRole="header">
            {t("computer.setup.title")}
          </Text>
          <Text size="footnote" tone="ink-2">
            {view.canSetUp ? t("computer.setup.body") : t("computer.setup.member", { name })}
          </Text>
        </View>
      </View>
      {view.canSetUp ? (
        <>
          <Fold title={t("computer.setup.whatTitle")}>
            <Text size="footnote" tone="ink-2">
              {t("computer.setup.what")}
            </Text>
          </Fold>
          <Button
            testID="computer-set-up"
            variant="primary"
            size="lg"
            busy={starting}
            onPress={onStart}
          >
            {t("computer.setup.start")}
          </Button>
        </>
      ) : null}
    </Card>
  );
}

/**
 * Hermes asking for the server's sudo password to install the programs. What the person types
 * goes straight to Hermes in the answer; the field is emptied once it is sent.
 */
export function SetupPasswordSheet({
  open,
  sending,
  onAnswer,
}: {
  open: boolean;
  sending: boolean;
  onAnswer: (password: string | null) => void;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const answer = (value: string | null) => {
    setPassword("");
    onAnswer(value);
  };
  const submit = () => {
    if (password && !sending) answer(password);
  };
  return (
    <Sheet
      open={open}
      onClose={() => answer(null)}
      title={t("computer.password.title")}
      footer={
        <View className="gap-2">
          <Button
            testID="computer-password-send"
            variant="primary"
            size="lg"
            disabled={!password}
            busy={sending}
            onPress={submit}
          >
            {t("computer.password.submit")}
          </Button>
          <Button testID="computer-password-decline" variant="quiet" onPress={() => answer(null)}>
            {t("computer.password.decline")}
          </Button>
        </View>
      }
    >
      <View className="gap-4 px-5">
        <Text size="footnote" tone="ink-2">
          {t("computer.password.description")}
        </Text>
        <Field
          testID="computer-password"
          label={t("computer.password.label")}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect={false}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={submit}
        />
      </View>
    </Sheet>
  );
}

function Code({ children, numberOfLines }: { children: string; numberOfLines?: number }) {
  return (
    <NativeText
      maxFontSizeMultiplier={MOST_GROWTH}
      selectable
      numberOfLines={numberOfLines}
      style={MONO}
      className="text-caption text-ink-2"
    >
      {children}
    </NativeText>
  );
}

/** A command to run by hand, with its copy button. */
function CopyLine({ text }: { text: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <View className="flex-row items-center gap-1 rounded-lg bg-sunken py-1 ps-3 pe-1">
      <NativeText
        maxFontSizeMultiplier={MOST_GROWTH}
        selectable
        style={MONO}
        className="flex-1 py-2 text-footnote text-ink"
      >
        {text}
      </NativeText>
      <IconButton
        icon={copied ? Check : Copy}
        label={copied ? t("computer.setup.copied") : t("computer.setup.copy")}
        onPress={() => void copy(text)}
      />
    </View>
  );
}
