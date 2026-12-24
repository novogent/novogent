import type {
  AllowedPerson,
  MessagingOverview,
  Platform,
  PlatformField,
} from "@novogent/api/schemas/messaging";
import type { AccessRequestsState } from "@novogent/core";
import {
  platformFieldsKey,
  useApi,
  usePlatformSettings,
  usePlatformSwitch,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp, ExternalLink, Info } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { SecretField, TextField } from "@/components/connections/fields";
import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

import { ChannelOwner } from "./channel-owner";
import { ChannelRules } from "./channel-rules";
import { CheckChannel, Heading, OpenLink, type ScreenBot, SetupHero, StatusPill } from "./parts";
import { People } from "./people";

/**
 * A messaging platform other than Telegram and WhatsApp: how it stands, its switch, the settings
 * Hermes declares for it, and who may write. Hermes's own words (names, settings, errors) stay in
 * English and are marked so.
 */
export function PlatformScreen({
  bot,
  platform,
  overview,
  canManage,
  access,
  allowed,
}: {
  bot: ScreenBot;
  platform: Platform;
  overview: MessagingOverview;
  canManage: boolean;
  access: AccessRequestsState;
  allowed: AllowedPerson[];
}) {
  const { t } = useTranslation();
  const live = platform.state !== "off" && platform.state !== "incomplete";
  return (
    <View className="gap-6 pt-2">
      <View className="gap-3">
        <SetupHero
          botId={bot.id}
          hue={bot.hue}
          platform={platform.id}
          state={platform.state === "problem" ? "offline" : "idle"}
        />
        <Heading title={t("messaging.onChannel", { name: bot.name, channel: platform.name })} />
        <StatusPill channel={platform} />
        {[platform.hermesSays, platform.description].map((said) =>
          said ? (
            <Text
              key={said}
              size="footnote"
              tone="ink-2"
              accessibilityLanguage="en"
              className="max-w-80 self-center text-center"
            >
              {said}
            </Text>
          ) : null,
        )}
      </View>
      {platform.shared ? (
        <Notice icon={Info}>{t("messaging.shared", { channel: platform.name })}</Notice>
      ) : null}
      {live ? <CheckChannel botId={bot.id} channel={platform.id} name={bot.name} /> : null}
      <PlatformRows botId={bot.id} platform={platform} canManage={canManage} />
      {canManage && !platform.shared ? (
        <PlatformSettings key={platformFieldsKey(platform)} botId={bot.id} platform={platform} />
      ) : !canManage && platform.state === "off" ? (
        <Notice icon={Info}>{t("messaging.ownerOnly")}</Notice>
      ) : null}
      {platform.guide ? (
        <OpenLink href={platform.guide} primary={false}>
          {t("messaging.platform.guide", { platform: platform.name })}
        </OpenLink>
      ) : null}
      {canManage && !platform.shared ? (
        <ChannelRules
          botId={bot.id}
          name={bot.name}
          platform={platform.id}
          rules={overview.rules[platform.id]}
        />
      ) : null}
      {canManage ? (
        <People
          botId={bot.id}
          name={bot.name}
          platform={platform.id}
          access={access}
          allowed={allowed}
        />
      ) : null}
      {canManage && !platform.shared && platform.fields.length > 0 && platform.state !== "off" ? (
        <ChannelOwner
          botId={bot.id}
          name={bot.name}
          platform={platform.id}
          platformName={platform.name}
          overview={overview}
        />
      ) : null}
    </View>
  );
}

function PlatformRows({
  botId,
  platform,
  canManage,
}: {
  botId: string;
  platform: Platform;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const { on, busy, switchable, toggle } = usePlatformSwitch(botId, platform, canManage);
  if (!switchable && !platform.homeChannel) return null;
  const label = t("messaging.platform.use", { platform: platform.name });
  return (
    <ListGroup>
      {switchable ? (
        <Row
          title={label}
          subtitle={on ? t("messaging.platform.offNote") : undefined}
          trailing={
            <Switch
              testID="platform-switch"
              checked={on}
              busy={busy}
              label={label}
              onCheckedChange={toggle}
            />
          }
        />
      ) : null}
      {platform.homeChannel ? (
        <Row
          title={t("messaging.platform.home")}
          subtitle={t("messaging.platform.homeNote")}
          detail={platform.homeChannel}
        />
      ) : null}
    </ListGroup>
  );
}

function PlatformSettings({ botId, platform }: { botId: string; platform: Platform }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  // The restart that finishes the change waits at the top of the page, out of sight from here.
  const form = usePlatformSettings(botId, platform, () =>
    tell({ text: t("messaging.restart.body") }),
  );
  const { advanced, formError } = form;
  const [unfolded, setUnfolded] = useState(false);
  const open = unfolded || form.advancedRefused;
  const field = (one: (typeof advanced)[number]) => <SettingField key={one.field.key} {...one} />;

  if (platform.fields.length === 0) return null;
  return (
    <View testID="platform-settings" className="gap-4">
      <View className="gap-1 px-1">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
          {t("messaging.platform.settings")}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("messaging.platform.settingsNote")}
        </Text>
      </View>
      {form.basic.map(field)}
      {advanced.length > 0 ? (
        <>
          <View className="items-start">
            <Button
              testID="platform-advanced"
              variant="quiet"
              icon={open ? ChevronUp : ChevronDown}
              accessibilityState={{ expanded: open }}
              onPress={() => setUnfolded(!open)}
            >
              {t("messaging.platform.advanced", { count: advanced.length })}
            </Button>
          </View>
          {open ? advanced.map(field) : null}
        </>
      ) : null}
      {formError ? (
        <Text
          size="footnote"
          tone="danger"
          accessibilityRole="alert"
          accessibilityLanguage={formError.byHermes ? "en" : undefined}
          className="px-1"
        >
          {formError.message}
        </Text>
      ) : null}
      <Button
        testID="platform-save"
        variant="primary"
        size="lg"
        busy={form.busy}
        disabled={!form.ready}
        onPress={form.save}
      >
        {form.submitLabel}
      </Button>
    </View>
  );
}

/**
 * One setting. A saved value never comes back, so a saved field shows it is saved and takes a new
 * value or its removal; a list of ids shows what Hermes keeps and is edited in place.
 */
function SettingField({
  field,
  value,
  cleared,
  error,
  onChange,
  onClear,
}: {
  field: PlatformField;
  value: string;
  cleared: boolean;
  error: string | null;
  onChange: (value: string) => void;
  onClear: (clear: boolean) => void;
}) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const saved = field.set && !field.list;
  const { url } = field;
  const props = {
    id: `platform-field-${field.key}`,
    label: field.required ? `${field.label} · ${t("messaging.platform.required")}` : field.label,
    hint:
      [
        field.description,
        field.list ? t("messaging.platform.listNote") : null,
        saved
          ? cleared
            ? t("messaging.platform.willRemove")
            : t("messaging.platform.savedNote")
          : null,
      ]
        .filter(Boolean)
        .join(" ") || undefined,
    error,
    value,
    onChange,
    editable: !cleared,
    placeholder: saved && !cleared ? t("messaging.platform.savedPlaceholder") : undefined,
    maxLength: 8192,
  };
  return (
    <View className="gap-2">
      {field.secret ? <SecretField {...props} /> : <TextField {...props} autoComplete="off" />}
      {saved || url ? (
        <View className="flex-row flex-wrap gap-2">
          {saved ? (
            <Button size="sm" onPress={() => onClear(!cleared)}>
              {cleared ? t("messaging.platform.keep") : t("messaging.platform.remove")}
            </Button>
          ) : null}
          {url ? (
            <Button
              size="sm"
              icon={ExternalLink}
              accessibilityRole="link"
              onPress={() => void openLink(url, workspace.origin)}
            >
              {t("messaging.platform.whereToFind")}
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
