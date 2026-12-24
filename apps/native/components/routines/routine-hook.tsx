import type { HookSigner, RoutineHook } from "@novogent/api/schemas/routines";
import {
  HOOK_SIGNERS,
  privateAddress,
  useHookForm,
  useHookTrial,
  useRoutineHook,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field as TextField } from "@novogent/ui-native/components/field";
import { Card } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Copy, FlaskConical, KeyRound, Webhook } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { MONO } from "@/components/chat/markdown";
import { useCopy } from "@/components/chat/use-copy";
import { RestartMessaging } from "@/components/messaging/notices";
import { useSession } from "@/lib/session";

import { Choices, Field, FooterNote } from "./controls";

/**
 * Starting a routine from a webhook: an address another service calls, with the secret it signs
 * each call with. Hermes runs the routine for a signed call only. The superadmin sets it up, turns
 * it on or off and replaces its secret; everyone sees whether it is on.
 */
export function RoutineHookSection({
  botId,
  routineId,
  routineName,
  onStarted,
}: {
  botId: string;
  routineId: string;
  routineName: string;
  /** A trial call started a run. */
  onStarted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const hook = useRoutineHook(botId, routineId);
  const { superadmin, secret } = hook;
  const [editing, setEditing] = useState(false);
  const [trying, setTrying] = useState(false);

  if (!hook.state || (!hook.state.hook && !superadmin)) return null;
  const { hook: current, listener } = hook.state;

  return (
    <View className="gap-1.5">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("routines.hook.title")}
      </Text>
      {!current ? (
        <Card className="items-start gap-3 px-4 py-3.5">
          <Text size="footnote" tone="ink-2">
            {t("routines.hook.intro")}
          </Text>
          <Button testID="hook-set-up" icon={Webhook} onPress={() => setEditing(true)}>
            {t("routines.hook.setUp")}
          </Button>
        </Card>
      ) : (
        <Card className="gap-3 px-4 py-3">
          <View
            testID={`hook-${current.on ? "on" : "off"}`}
            className="min-h-11 flex-row items-center gap-3"
          >
            <View className="flex-1">
              <Text size="subhead" strong>
                {t("routines.hook.label")}
              </Text>
              <Text size="footnote" tone="ink-2">
                {current.on ? t("routines.hook.on") : t("routines.hook.off")}
              </Text>
            </View>
            {superadmin ? (
              <Switch
                testID="hook-switch"
                checked={current.on}
                label={t("routines.hook.toggle", { name: routineName })}
                busy={hook.toggling}
                onCheckedChange={hook.setOn}
              />
            ) : null}
          </View>
          <Address path={current.path} />
          <Text size="footnote" tone="ink-2">
            {[
              t("routines.hook.signedAs", { signer: t(`routines.hook.signers.${current.signer}`) }),
              ...(current.events.length
                ? [t("routines.hook.events", { events: joinList(current.events, i18n.language) })]
                : []),
            ].join(" ")}
          </Text>
          {current.on ? (
            <ListenerNote state={listener} botId={botId} onRestarted={hook.reread} />
          ) : null}
          {secret ? (
            <SecretPanel secret={secret} signer={current.signer} onDone={hook.hideSecret} />
          ) : null}
          {superadmin ? (
            <View className="flex-row flex-wrap gap-2 pb-1">
              <Button testID="hook-change" onPress={() => setEditing(true)}>
                {t("routines.hook.change")}
              </Button>
              {current.on && listener === "listening" ? (
                <Button testID="hook-try" icon={FlaskConical} onPress={() => setTrying(true)}>
                  {t("routines.hook.trial.open")}
                </Button>
              ) : null}
              <Button
                testID="hook-new-secret"
                icon={KeyRound}
                busy={hook.renewing}
                onPress={hook.newSecret}
              >
                {t("routines.hook.newSecret")}
              </Button>
            </View>
          ) : null}
        </Card>
      )}
      {superadmin ? (
        <HookSheet
          open={editing}
          onOpenChange={setEditing}
          routineName={routineName}
          botId={botId}
          routineId={routineId}
          current={current}
          onSaved={(saved) => {
            hook.saved(saved);
            setEditing(false);
          }}
        />
      ) : null}
      {superadmin && current ? (
        <TrialSheet
          open={trying}
          onOpenChange={setTrying}
          routineName={routineName}
          botId={botId}
          routineId={routineId}
          events={current.events}
          onStarted={() => {
            setTrying(false);
            onStarted();
          }}
        />
      ) : null}
    </View>
  );
}

/** One line to copy: the webhook's address or its secret. */
function CopyLine({
  value,
  label,
  testID,
}: {
  value: string;
  /** Names the button that copies it. */
  label: string;
  testID: string;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <View className="min-h-12 flex-row items-center gap-2 rounded-lg bg-fill-2 py-0.5 pe-0.5 ps-3">
      <Text
        testID={testID}
        size="footnote"
        numberOfLines={1}
        ellipsizeMode="middle"
        style={[MONO, { writingDirection: "ltr" }]}
        className="flex-1"
      >
        {value}
      </Text>
      <IconButton
        testID={`${testID}-copy`}
        icon={copied ? Check : Copy}
        label={copied ? t("routines.hook.copied") : label}
        onPress={() => void copy(value)}
      />
    </View>
  );
}

function Address({ path }: { path: string }) {
  const { t } = useTranslation();
  const { url, workspace } = useSession();
  // Another service calls from outside, where the address this phone uses at home means nothing.
  const outside = workspace.addresses.find((each) => each.startsWith("https:"));
  const address = outside ? `${outside}${path}` : url(path);
  return (
    <View className="gap-1.5">
      <CopyLine testID="hook-address" value={address} label={t("routines.hook.copyAddress")} />
      {privateAddress(address) ? (
        <Text size="footnote" tone="ink-2">
          {t("routines.hook.privateAddress")}
        </Text>
      ) : null}
    </View>
  );
}

function ListenerNote({
  state,
  botId,
  onRestarted,
}: {
  state: RoutineHook["listener"];
  botId: string;
  onRestarted: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  if (state === "listening") return null;
  if (state === "starting")
    return (
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
        {t("routines.hook.listener.starting")}
      </Text>
    );
  return (
    <View
      accessibilityLiveRegion="polite"
      className="items-start gap-2 rounded-lg border border-line-strong px-3 py-2.5"
    >
      <Text size="footnote" tone="ink-2">
        {state === "off" ? t("routines.hook.listener.off") : t("routines.hook.listener.waiting")}
      </Text>
      {state === "waiting" ? <RestartMessaging botId={botId} onRestarted={onRestarted} /> : null}
    </View>
  );
}

function SecretPanel({
  secret,
  signer,
  onDone,
}: {
  secret: string;
  signer: HookSigner;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View accessibilityLiveRegion="polite" className="gap-2 rounded-lg bg-accent-soft p-3">
      <View className="gap-0.5">
        <Text size="subhead" strong>
          {t("routines.hook.secret.title")}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("routines.hook.secret.body")}
        </Text>
      </View>
      <CopyLine testID="hook-secret" value={secret} label={t("routines.hook.secret.copy")} />
      <Text size="footnote" tone="ink-2">
        {t(`routines.hook.signerHints.${signer}`)}
      </Text>
      <View className="items-start">
        <Button testID="hook-secret-done" onPress={onDone}>
          {t("routines.hook.secret.done")}
        </Button>
      </View>
    </View>
  );
}

/** Sends the webhook a signed call with a sample in it, so a rule is seen to work before a service calls. */
function TrialSheet({
  open,
  onOpenChange,
  routineName,
  botId,
  routineId,
  events,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routineName: string;
  botId: string;
  routineId: string;
  events: string[];
  onStarted: () => void;
}) {
  const { t } = useTranslation();
  const trial = useHookTrial({ botId, routineId, events, onStarted });
  return (
    <Sheet
      open={open}
      onClose={() => {
        trial.forget();
        onOpenChange(false);
      }}
      title={t("routines.hook.trial.title", { name: routineName })}
      footer={
        <View>
          <FooterNote failure={trial.failure} />
          <Button
            testID="hook-try-send"
            variant="primary"
            size="lg"
            disabled={trial.bad}
            busy={trial.pending}
            onPress={trial.submit}
          >
            {t("routines.hook.trial.send")}
          </Button>
        </View>
      }
    >
      <View className="gap-6 px-5">
        <Text size="subhead" tone="ink-2">
          {t("routines.hook.trial.intro")}
        </Text>
        {trial.event && events.length > 1 ? (
          <Field label={t("routines.hook.trial.event")}>
            <Choices
              label={t("routines.hook.trial.event")}
              value={trial.event}
              options={events.map((each) => ({ value: each, label: each }))}
              onChange={trial.setEvent}
            />
          </Field>
        ) : null}
        <TextField
          testID="hook-sample"
          label={t("routines.hook.trial.sample")}
          hint={t("routines.hook.trial.sampleHint")}
          error={trial.bad ? t("routines.hook.trial.sampleBad") : undefined}
          value={trial.sample}
          onChangeText={trial.setSample}
          maxLength={100_000}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          smartInsertDelete={false}
          multiline
        />
      </View>
    </Sheet>
  );
}

function HookSheet({
  open,
  onOpenChange,
  routineName,
  botId,
  routineId,
  current,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routineName: string;
  botId: string;
  routineId: string;
  current: RoutineHook["hook"];
  onSaved: (saved: RoutineHook & { secret: string | null }) => void;
}) {
  const { t } = useTranslation();
  const form = useHookForm({ botId, routineId, current, open, onSaved });
  const plain = {
    autoComplete: "off",
    autoCapitalize: "none",
    autoCorrect: false,
    spellCheck: false,
  } as const;
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("routines.hook.sheet.title", { name: routineName })}
      footer={
        <View>
          <FooterNote failure={form.failure} />
          <Button
            testID="hook-save"
            variant="primary"
            size="lg"
            disabled={form.badSecret}
            busy={form.pending}
            onPress={form.submit}
          >
            {form.pending ? t("routines.hook.sheet.saving") : t("routines.hook.sheet.save")}
          </Button>
        </View>
      }
    >
      <View className="gap-6 px-5">
        <Text size="subhead" tone="ink-2">
          {t("routines.hook.intro")}
        </Text>
        <Field label={t("routines.hook.sheet.signer")}>
          <Choices
            label={t("routines.hook.sheet.signer")}
            value={form.signer}
            options={HOOK_SIGNERS.map((each) => ({
              value: each,
              label: t(`routines.hook.signers.${each}`),
            }))}
            onChange={form.setSigner}
          />
          <Text size="footnote" tone="ink-2">
            {t(`routines.hook.signerHints.${form.signer}`)}
          </Text>
        </Field>
        <TextField
          testID="hook-events"
          label={t("routines.hook.sheet.events")}
          hint={t("routines.hook.sheet.eventsHint")}
          value={form.events}
          onChangeText={form.setEvents}
          maxLength={600}
          {...plain}
        />
        <TextField
          testID="hook-secret-field"
          label={t("routines.hook.sheet.secret")}
          hint={current ? t("routines.hook.sheet.secretKeep") : t("routines.hook.sheet.secretHint")}
          error={form.badSecret ? t("routines.hook.sheet.secretBad") : undefined}
          value={form.secret}
          onChangeText={form.setSecret}
          maxLength={256}
          {...plain}
        />
      </View>
    </Sheet>
  );
}
