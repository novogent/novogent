import type {
  AllowedPerson,
  MessagingOverview,
  Platform,
  PlatformField,
} from "@novogent/api/schemas/messaging";
import type { AccessRequestsState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { SecretField, TextField } from "@/components/connections/fields";
import { ListGroup, Row } from "@/components/settings/list";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { ChannelOwner } from "./channel-owner";
import { ChannelRules } from "./channel-rules";
import {
  channelIssue,
  CheckChannel,
  OpenLink,
  SetupHero,
  StatusPill,
  type ScreenBot,
} from "./parts";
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
    <div className="flex flex-col items-center pt-4 text-center">
      <SetupHero
        botId={bot.id}
        hue={bot.hue}
        platform={platform.id}
        state={platform.state === "problem" ? "offline" : "idle"}
      />
      <h2 className="mt-5 text-title">
        {t("messaging.onChannel", { name: bot.name, channel: platform.name })}
      </h2>
      <StatusPill channel={platform} />
      {platform.hermesSays ? (
        <p lang="en" className="mt-2 max-w-80 text-footnote text-pretty text-ink-2">
          {platform.hermesSays}
        </p>
      ) : null}
      {platform.description ? (
        <p lang="en" className="mt-4 max-w-80 text-subhead text-balance text-ink-2">
          {platform.description}
        </p>
      ) : null}
      {platform.shared ? (
        <Notice className="mt-6">{t("messaging.shared", { channel: platform.name })}</Notice>
      ) : null}
      {live ? <CheckChannel botId={bot.id} channel={platform.id} name={bot.name} /> : null}
      <div className="mt-8 w-full space-y-6 text-start">
        <PlatformRows botId={bot.id} platform={platform} canManage={canManage} />
        {canManage && !platform.shared ? (
          <PlatformSettings key={fieldsKey(platform)} botId={bot.id} platform={platform} />
        ) : !canManage && platform.state === "off" ? (
          <Notice>{t("messaging.ownerOnly")}</Notice>
        ) : null}
        {platform.guide ? (
          <OpenLink href={platform.guide} primary={false}>
            {t("messaging.platform.guide", { platform: platform.name })}
          </OpenLink>
        ) : null}
      </div>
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
    </div>
  );
}

/** The form starts over whenever Hermes's saved settings change under it. */
const fieldsKey = (platform: Platform) =>
  platform.fields.map((field) => `${field.key}:${field.set}:${field.value ?? ""}`).join("|");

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
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const on = platform.state !== "off";
  const switchable = canManage && !platform.shared && (on || platform.configured);
  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      const result = await client.messaging.savePlatform({
        botId,
        platform: platform.id,
        enabled: next,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
      toast(
        t(next ? "messaging.platform.turnedOn" : "messaging.platform.turnedOff", {
          platform: platform.name,
        }),
      );
    } catch (error) {
      toast.error(t(channelIssue(error) ?? "messaging.platform.switchFailed"));
    } finally {
      setBusy(false);
    }
  };
  const rows: ReactNode[] = [];
  if (switchable) {
    rows.push(
      <Row
        key="switch"
        id="platform-switch"
        title={t("messaging.platform.use", { platform: platform.name })}
        subtitle={on ? t("messaging.platform.offNote") : null}
        wrap
        trailing={
          <Switch
            checked={on}
            busy={busy}
            label={t("messaging.platform.use", { platform: platform.name })}
            onCheckedChange={(next) => void toggle(next)}
          />
        }
      />,
    );
  }
  if (platform.homeChannel) {
    rows.push(
      <Row
        key="home"
        title={t("messaging.platform.home")}
        subtitle={t("messaging.platform.homeNote")}
        detail={platform.homeChannel}
      />,
    );
  }
  return rows.length > 0 ? <ListGroup>{rows}</ListGroup> : null;
}

/** What one field holds while the owner edits it. */
interface Draft {
  values: Record<string, string>;
  cleared: ReadonlySet<string>;
}

const startDraft = (fields: readonly PlatformField[]): Draft => ({
  values: Object.fromEntries(
    fields.filter((field) => field.list).map((field) => [field.key, field.value ?? ""]),
  ),
  cleared: new Set(),
});

/** The change Hermes gets: typed values, emptied lists and removed settings. */
function changeOf(fields: readonly PlatformField[], draft: Draft) {
  const values: Record<string, string> = {};
  const clear: string[] = [];
  for (const field of fields) {
    const typed = draft.values[field.key]?.trim() ?? "";
    if (field.list) {
      if (typed === (field.value ?? "").trim()) continue;
      if (typed) values[field.key] = typed;
      else if (field.set) clear.push(field.key);
    } else if (draft.cleared.has(field.key)) {
      clear.push(field.key);
    } else if (typed) {
      values[field.key] = typed;
    }
  }
  return { values, clear };
}

function PlatformSettings({ botId, platform }: { botId: string; platform: Platform }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => startDraft(platform.fields));
  const [refused, setRefused] = useState<{
    field: string | null;
    message: string;
    lang?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const first = platform.state === "off" && !platform.configured;
  const change = changeOf(platform.fields, draft);
  const dirty = Object.keys(change.values).length > 0 || change.clear.length > 0;
  const missing = platform.fields.some(
    (field) =>
      field.required &&
      !draft.values[field.key]?.trim() &&
      (!field.set || draft.cleared.has(field.key)),
  );
  const known = new Set(platform.fields.map((field) => field.key));
  const formError = refused && (!refused.field || !known.has(refused.field)) ? refused : null;
  const basic = platform.fields.filter((field) => !field.advanced);
  const advanced = platform.fields.filter((field) => field.advanced);

  const save = async () => {
    setBusy(true);
    setRefused(null);
    try {
      const result = await client.messaging.savePlatform({
        botId,
        platform: platform.id,
        enabled: first ? true : undefined,
        ...change,
      });
      if (!result.ok) {
        setRefused({ field: result.field, message: result.message, lang: "en" });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
      toast(t("messaging.platform.saved", { platform: platform.name }));
      // The restart that finishes the change waits at the top of the page: take the owner there.
      if (result.restart === "needed") {
        requestAnimationFrame(() =>
          document.querySelector<HTMLButtonElement>("[data-restart]")?.focus(),
        );
      }
    } catch (error) {
      setRefused({
        field: null,
        message: t(channelIssue(error, true) ?? "messaging.platform.failed"),
      });
    } finally {
      setBusy(false);
    }
  };

  const field = (one: PlatformField) => (
    <SettingField
      key={one.key}
      field={one}
      value={draft.values[one.key] ?? ""}
      cleared={draft.cleared.has(one.key)}
      error={refused?.field === one.key ? refused.message : null}
      onChange={(value) =>
        setDraft((all) => ({ ...all, values: { ...all.values, [one.key]: value } }))
      }
      onClear={(clear) =>
        setDraft((all) => {
          const cleared = new Set(all.cleared);
          if (clear) cleared.add(one.key);
          else cleared.delete(one.key);
          return { values: { ...all.values, [one.key]: "" }, cleared };
        })
      }
    />
  );

  if (platform.fields.length === 0) return null;
  return (
    <form
      id="platform-settings"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && dirty && !missing) void save();
      }}
    >
      <div className="space-y-1 px-4">
        <h3 className="text-footnote font-semibold text-ink-2">
          {t("messaging.platform.settings")}
        </h3>
        <p className="text-footnote text-pretty text-ink-2">
          {t("messaging.platform.settingsNote")}
        </p>
      </div>
      {basic.map(field)}
      {advanced.length > 0 ? (
        <details
          className="group rounded-xl bg-fill-1 px-1 pb-1"
          open={advanced.some((one) => one.key === refused?.field) || undefined}
        >
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-subhead font-medium text-ink-2 select-none hover:text-ink">
            {t("messaging.platform.advanced", { count: advanced.length })}
          </summary>
          <div className="space-y-4 pt-2 pb-3">{advanced.map(field)}</div>
        </details>
      ) : null}
      {formError ? (
        <p
          role="alert"
          lang={formError.lang}
          className="px-4 text-footnote text-pretty text-danger"
        >
          {formError.message}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        busy={busy}
        disabled={busy || !dirty || missing}
      >
        {busy
          ? t("messaging.platform.saving")
          : first
            ? t("messaging.platform.connect", { platform: platform.name })
            : t("messaging.platform.save")}
      </Button>
    </form>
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
  const id = `platform-field-${field.key}`;
  const saved = field.set && !field.list;
  const label = (
    <>
      <span lang="en">{field.label}</span>
      {field.required ? (
        <span className="font-normal text-ink-3"> · {t("messaging.platform.required")}</span>
      ) : null}
    </>
  );
  const hint = (
    <>
      {field.description ? <span lang="en">{field.description} </span> : null}
      {field.list ? t("messaging.platform.listNote") : null}
      {saved
        ? cleared
          ? t("messaging.platform.willRemove")
          : t("messaging.platform.savedNote")
        : null}
      {saved ? (
        <>
          {" "}
          <button
            type="button"
            className="font-medium text-ink underline underline-offset-2 hover:text-accent"
            onClick={() => onClear(!cleared)}
          >
            {cleared ? t("messaging.platform.keep") : t("messaging.platform.remove")}
          </button>
        </>
      ) : null}
      {field.url ? (
        <>
          {" "}
          <a
            href={field.url}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-ink underline underline-offset-2 hover:text-accent"
          >
            {t("messaging.platform.whereToFind")}
          </a>
        </>
      ) : null}
    </>
  );
  const props = {
    id,
    label,
    hint,
    error,
    value,
    onChange,
    disabled: cleared,
    placeholder: saved && !cleared ? t("messaging.platform.savedPlaceholder") : undefined,
    "aria-required": field.required && !field.set ? true : undefined,
    maxLength: 8192,
  };
  return field.secret ? (
    <SecretField {...props} />
  ) : (
    <TextField {...props} autoComplete="off" spellCheck={false} />
  );
}
