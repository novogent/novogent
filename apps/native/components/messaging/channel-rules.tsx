import type { ChannelRules as Rules, StrangerRule } from "@novogent/api/schemas/messaging";
import { useChannelRules } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";

import { TextField } from "@/components/connections/fields";

const STRANGERS: readonly StrangerRule[] = ["pair", "decline", "ignore"];

/** One rule: its name, the control and a line on what it does. */
function Rule({
  title,
  note,
  children,
}: {
  title: string;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <View className="gap-2">
      <Text size="subhead" strong>
        {title}
      </Text>
      {children}
      {note ? (
        <Text size="footnote" tone="ink-2">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * When a Bot answers on a platform: in its channels, for whom they are one conversation, and what a
 * stranger hears. Only what the platform has is drawn; what the owner changed is saved together,
 * and the receipt takes it back.
 */
export function ChannelRules({
  botId,
  name,
  platform,
  rules,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform. */
  platform: string;
  rules: Rules | undefined;
}) {
  if (!rules || Object.keys(rules).length === 0) return null;
  // The form starts over whenever the saved rules change under it.
  return (
    <RulesForm
      key={JSON.stringify(rules)}
      botId={botId}
      name={name}
      platform={platform}
      rules={rules}
    />
  );
}

function RulesForm({
  botId,
  name,
  platform,
  rules,
}: {
  botId: string;
  name: string;
  platform: string;
  rules: Rules;
}) {
  const { t } = useTranslation();
  const form = useChannelRules({ botId, platform, rules });
  const { mention, together, strangers } = form;
  const byHand = (value: unknown, note: string | null) =>
    value === null ? t("messaging.rules.byHand") : note;
  const list = (
    id: "free" | "allowed",
    value: string,
    onChange: (value: string) => void,
    hint: string,
  ) => (
    <TextField
      id={`rule-${id}`}
      label={t(`messaging.rules.${id}`)}
      hint={byHand(rules[id], hint) ?? undefined}
      value={value}
      onChange={onChange}
      maxLength={8000}
      autoComplete="off"
    />
  );

  return (
    <View testID="channel-rules" className="gap-3">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("messaging.rules.title", { name })}
      </Text>
      <Card className="gap-6 p-4">
        {rules.mention !== undefined ? (
          <Rule
            title={t("messaging.rules.mention")}
            note={byHand(
              mention,
              platform === "telegram" && mention === false
                ? t("messaging.rules.telegramPrivacy", { name })
                : null,
            )}
          >
            <Segmented<"" | "always" | "mentioned">
              legend={t("messaging.rules.mention")}
              value={mention === null ? "" : mention ? "mentioned" : "always"}
              options={[
                { value: "always", label: t("messaging.rules.always") },
                { value: "mentioned", label: t("messaging.rules.mentioned") },
              ]}
              onChange={(value) => form.setMention(value === "mentioned")}
            />
          </Rule>
        ) : null}
        {rules.free !== undefined && mention !== false
          ? list("free", form.free, form.setFree, t("messaging.rules.freeNote", { name }))
          : null}
        {rules.allowed !== undefined
          ? list(
              "allowed",
              form.allowed,
              form.setAllowed,
              [
                t("messaging.rules.allowedNote", { name }),
                platform === "discord" ? t("messaging.rules.discordOpen", { name }) : null,
              ]
                .filter(Boolean)
                .join(" "),
            )
          : null}
        {together !== undefined ? (
          <Rule title={t("messaging.rules.together")} note={t("messaging.rules.togetherNote")}>
            <Segmented
              legend={t("messaging.rules.together")}
              value={together ? "shared" : "own"}
              options={[
                { value: "own", label: t("messaging.rules.own") },
                { value: "shared", label: t("messaging.rules.shared") },
              ]}
              onChange={(value) => form.setTogether(value === "shared")}
            />
          </Rule>
        ) : null}
        {strangers !== undefined ? (
          <Rule
            title={t("messaging.rules.strangers")}
            note={`${t(`messaging.rules.strangerNote.${strangers}`, { name })} ${t("messaging.rules.strangersNote")}`}
          >
            <Segmented
              legend={t("messaging.rules.strangers")}
              value={strangers}
              options={STRANGERS.map((value) => ({
                value,
                label: t(`messaging.rules.stranger.${value}`),
              }))}
              onChange={form.setStrangers}
            />
          </Rule>
        ) : null}
      </Card>
      {form.restarts ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="px-1">
          {t("messaging.rules.restarts")}
        </Text>
      ) : null}
      {form.problem ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {form.problem}
        </Text>
      ) : null}
      <Button
        testID="rules-save"
        size="lg"
        busy={form.saving}
        disabled={!form.dirty}
        onPress={form.save}
      >
        {form.saving ? t("messaging.platform.saving") : t("messaging.platform.save")}
      </Button>
    </View>
  );
}
