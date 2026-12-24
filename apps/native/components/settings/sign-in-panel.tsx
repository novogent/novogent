import type { SignInOption, TerminalSignIn } from "@novogent/api/schemas/accounts";
import { clock, secondsLeft, type SignIn, useSignIn } from "@novogent/core";
import { useAccountsRecheck, useSignInFailure } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { dismissBrowser, openBrowserAsync } from "expo-web-browser";
import { ArrowUpRight, Check, Copy } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { MONO } from "@/components/chat/markdown";
import { useCopy } from "@/components/chat/use-copy";
import { useSession } from "@/lib/session";

import { useModelHome } from "./model-home";

/**
 * Signing in to an account: pick the account (none to pick with one), then copy the code and open
 * the provider's page over the app, or sign in on the provider's own page. Hermes notices when the
 * person is done, and the page goes away by itself. `terminal` lists the accounts a provider lets
 * sign in only from the server's terminal, each with its command.
 */
export function SignInPanel({
  ways,
  terminal = [],
  onConnected,
}: {
  ways: SignInOption[];
  terminal?: TerminalSignIn[];
  onConnected: (name: string) => void;
}) {
  const { t } = useTranslation();
  const { client } = useSession();
  const [chosen, setChosen] = useState(ways.find((w) => !w.connected)?.id ?? ways[0]?.id ?? "");
  const name = ways.find((w) => w.id === chosen)?.name ?? "";
  const { home } = useModelHome();
  const signIn = useSignIn(client, home, () => {
    // Android's own tab stays until the person leaves it; the system lets no app close it.
    if (Platform.OS === "ios") dismissBrowser();
    onConnected(name);
  });
  const { flow } = signIn;
  const failure = useSignInFailure();

  if (ways.length === 0)
    return terminal.length > 0 ? (
      <TerminalSignIns rows={terminal} />
    ) : (
      <Text size="subhead" tone="ink-2">
        {t("accounts.signIn.none")}
      </Text>
    );

  if (flow.status === "waiting")
    return flow.code === null ? (
      <PageSignIn signIn={signIn} name={name} url={flow.url} />
    ) : (
      <CodeSignIn signIn={signIn} name={name} url={flow.url} code={flow.code} />
    );

  if (flow.status === "expired" || flow.status === "failed") {
    const words = failure(flow, name);
    return (
      <View className="gap-3">
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="gap-1">
          <Text strong className="text-center">
            {words.title}
          </Text>
          <Text size="subhead" tone="ink-2" className="text-center">
            {words.body}
          </Text>
        </View>
        <Button variant="primary" size="lg" onPress={() => signIn.start(chosen)}>
          {words.retry}
        </Button>
        <Button size="lg" onPress={signIn.cancel}>
          {t("accounts.signIn.other")}
        </Button>
      </View>
    );
  }

  const starting = flow.status === "starting";
  return (
    <View className="gap-4">
      {ways.length > 1 ? (
        <ListGroup title={t("accounts.signIn.choose")}>
          {ways.map((way) => (
            <Row
              key={way.id}
              testID={`sign-in-${way.id}`}
              title={way.name}
              detail={way.connected ? t("accounts.connected") : undefined}
              chosen={chosen === way.id}
              onPress={() => setChosen(way.id)}
            />
          ))}
        </ListGroup>
      ) : null}
      <Button
        testID="sign-in-start"
        variant="primary"
        size="lg"
        disabled={!chosen}
        busy={starting}
        onPress={() => signIn.start(chosen)}
      >
        {starting
          ? t("accounts.signIn.starting")
          : ways.length === 1 && ways[0]?.connected
            ? t("accounts.service.signInAgain")
            : t("accounts.ways.account")}
      </Button>
      {terminal.length > 0 ? <TerminalSignIns rows={terminal} /> : null}
    </View>
  );
}

/** That Hermes waits for the person, and for how long the code or the page still works. */
function Waiting({ signIn }: { signIn: SignIn }) {
  const { t } = useTranslation();
  const spinner = useCSSVariable("--color-ink-2");
  const { flow } = signIn;
  const left = flow.status === "waiting" ? secondsLeft(flow.expiresAt, signIn.now) : 0;
  return (
    <View className="flex-row items-center gap-2">
      <ActivityIndicator size="small" color={String(spinner)} />
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="flex-1">
        {t("accounts.signIn.waiting")}
      </Text>
      <Text size="footnote" tone="ink-2" className="tabular-nums">
        {t("accounts.signIn.expires", { time: clock(left) })}
      </Text>
    </View>
  );
}

/** A code the person types on the provider's page, which copies itself as the page opens. */
function CodeSignIn({
  signIn,
  name,
  url,
  code,
}: {
  signIn: SignIn;
  name: string;
  url: string;
  code: string;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <View className="gap-3">
      <Text size="subhead" tone="ink-2">
        {t("accounts.signIn.codeIntro", { name })}
      </Text>
      <Pressable
        testID="sign-in-code"
        accessibilityLabel={`${[...code].join(" ")}, ${t("accounts.signIn.copy")}`}
        onPress={() => void copy(code)}
        className="items-center gap-1.5 rounded-2xl border border-line bg-field px-4 pt-5 pb-3"
      >
        <Text size="large" className="tracking-code tabular-nums">
          {code}
        </Text>
        <View className="flex-row items-center gap-1">
          <Icon icon={copied ? Check : Copy} size={14} tone={copied ? "success" : "ink-2"} />
          <Text size="caption" tone="ink-2" accessibilityLiveRegion="polite">
            {copied ? t("accounts.signIn.copied") : t("accounts.signIn.copy")}
          </Text>
        </View>
      </Pressable>
      <Button
        testID="sign-in-open"
        variant="primary"
        size="lg"
        icon={ArrowUpRight}
        onPress={() => void copy(code).finally(() => void openBrowserAsync(url))}
      >
        {t("accounts.signIn.open", { name })}
      </Button>
      <Waiting signIn={signIn} />
      <Button size="lg" onPress={signIn.cancel}>
        {t("accounts.cancel")}
      </Button>
    </View>
  );
}

/**
 * Signing in on the provider's own page. The page sends the person back to an address on the
 * server; from a phone that address does not open, so the person pastes it here instead.
 */
function PageSignIn({ signIn, name, url }: { signIn: SignIn; name: string; url: string }) {
  const { t } = useTranslation();
  const [address, setAddress] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "refused">("idle");
  const send = () => {
    const typed = address.trim();
    if (!typed || state === "sending") return;
    setState("sending");
    void signIn.submit(typed).then((ok) => setState(ok ? "idle" : "refused"));
  };
  return (
    <View className="gap-3">
      <Text size="subhead" tone="ink-2">
        {t("accounts.signIn.pageIntro", { name })}
      </Text>
      <Button
        testID="sign-in-open"
        variant="primary"
        size="lg"
        icon={ArrowUpRight}
        onPress={() => void openBrowserAsync(url)}
      >
        {t("accounts.signIn.openPage", { name })}
      </Button>
      <Waiting signIn={signIn} />
      <View className="gap-3 pt-3">
        <View className="gap-0.5">
          <Text strong>{t("accounts.signIn.pasteTitle")}</Text>
          <Text size="footnote" tone="ink-2">
            {t("accounts.signIn.pasteHint")}
          </Text>
        </View>
        <Field
          testID="sign-in-address"
          label={t("accounts.signIn.pasteLabel")}
          error={state === "refused" ? t("accounts.signIn.pasteRejected") : undefined}
          value={address}
          onChangeText={(next) => {
            setAddress(next);
            if (state === "refused") setState("idle");
          }}
          onSubmitEditing={send}
          returnKeyType="done"
          placeholder={t("accounts.signIn.pastePlaceholder")}
          keyboardType="url"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
        <Button size="lg" disabled={!address.trim()} busy={state === "sending"} onPress={send}>
          {state === "sending"
            ? t("accounts.signIn.pasteChecking")
            : t("accounts.signIn.pasteSubmit")}
        </Button>
      </View>
      <Button variant="quiet" size="lg" onPress={signIn.cancel}>
        {t("accounts.cancel")}
      </Button>
    </View>
  );
}

/**
 * Accounts signed in to only from a terminal on the server: each command, ready to copy, and a
 * way to look again once the person has run it there.
 */
export function TerminalSignIns({ rows }: { rows: TerminalSignIn[] }) {
  const { t } = useTranslation();
  const { home } = useModelHome();
  const { checking, check } = useAccountsRecheck(home);
  return (
    <View className="gap-3">
      <ListGroup
        title={t("accounts.signIn.terminalTitle")}
        footer={t("accounts.signIn.terminalBody")}
      >
        {rows.map((row) => (
          <TerminalRow key={row.id} row={row} />
        ))}
      </ListGroup>
      <Button size="lg" busy={checking} onPress={check}>
        {t("accounts.signIn.checkAgain")}
      </Button>
    </View>
  );
}

function TerminalRow({ row }: { row: TerminalSignIn }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <View className="gap-1.5 px-4 py-3">
      <View className="flex-row items-baseline gap-2">
        <Text className="flex-1">{row.name}</Text>
        {row.connected ? (
          <Text size="footnote" tone="ink-2">
            {t("accounts.connected")}
          </Text>
        ) : null}
      </View>
      <View className="flex-row items-center gap-2">
        <View className="flex-1 rounded-md bg-fill-1 px-2.5 py-2">
          <Text size="footnote" selectable style={MONO}>
            {row.command}
          </Text>
        </View>
        <IconButton
          testID={`terminal-copy-${row.id}`}
          icon={copied ? Check : Copy}
          label={
            copied
              ? t("accounts.signIn.terminalCopied")
              : t("accounts.signIn.terminalCopy", { name: row.name })
          }
          onPress={() => void copy(row.command)}
        />
      </View>
    </View>
  );
}
