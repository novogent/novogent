import type { HermesSettingView, SettingHeld } from "@novogent/api/schemas/hermes-settings";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, type LinkProps } from "@tanstack/react-router";
import { useDeferredValue, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ButtonRow, ListGroup } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import type { SettingValue } from "./known";
import { turnedDown, useSaveSetting } from "./save";

/** The shortest search the server takes. */
const MIN_SEARCH = 2;

/** Every other setting of Hermes, found by its words and shown with Hermes's own name for it. */
export function AdvancedSettings({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const valueWords = useValueWords();
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<HermesSettingView | null>(null);
  const [open, setOpen] = useState(false);
  const search = useDeferredValue(typed.trim().slice(0, 100));
  const asked = search.length >= MIN_SEARCH;
  const list = useQuery({
    ...orpc.hermesSettings.list.queryOptions({ input: { botId, search } }),
    enabled: asked,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const { settings = [], found = 0 } = list.data ?? {};
  return (
    <section aria-labelledby="advanced-settings" className="space-y-3">
      <div className="space-y-1 px-1">
        <h2 id="advanced-settings" className="text-footnote font-medium text-ink-2">
          {t("botSettings.advanced.title")}
        </h2>
        <p className="text-footnote text-pretty text-ink-2">{t("botSettings.advanced.note")}</p>
      </div>
      <SearchField
        name="settings-search"
        label={t("botSettings.advanced.search")}
        value={typed}
        onChange={setTyped}
      />
      {!asked ? null : list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <LoadError message={t("botSettings.advanced.failed")} onRetry={() => void list.refetch()} />
      ) : found === 0 ? (
        <p role="status" className="px-1 text-subhead text-ink-2">
          {t("botSettings.advanced.none")}
        </p>
      ) : (
        <ListGroup
          footer={
            found > settings.length ? t("botSettings.advanced.more", { count: found }) : undefined
          }
        >
          {settings.map((setting) => (
            <ButtonRow
              key={setting.key}
              id={`setting-${setting.key}`}
              title={setting.description || setting.key}
              subtitle={<span dir="ltr">{setting.key}</span>}
              detail={valueWords(setting)}
              chevron
              onClick={() => {
                setPicked(setting);
                setOpen(true);
              }}
            />
          ))}
        </ListGroup>
      )}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={picked?.description || picked?.key || t("botSettings.advanced.title")}
        description={picked ? <span dir="ltr">{picked.key}</span> : undefined}
      >
        {picked?.held ? (
          <HeldNote botId={botId} held={picked.held} />
        ) : picked ? (
          <SettingForm
            key={picked.key}
            botId={botId}
            setting={picked}
            onSaved={() => setOpen(false)}
          />
        ) : null}
      </Sheet>
    </section>
  );
}

/** A setting's value at the end of its row, or why it has none there. */
function useValueWords() {
  const { t } = useTranslation();
  const plain = (value: unknown): string => {
    if (value === true) return t("botSettings.advanced.on");
    if (value === false) return t("botSettings.advanced.off");
    if (value === null || value === "" || (Array.isArray(value) && value.length === 0))
      return t("botSettings.advanced.empty");
    return Array.isArray(value) ? value.join(", ") : String(value);
  };
  return Object.assign(
    ({ held, value }: HermesSettingView) => {
      switch (held?.by) {
        case "action":
          return t("botSettings.advanced.elsewhere");
        case "guard":
        case "bot":
          return t("botSettings.advanced.locked");
        case "secret":
          return t("botSettings.advanced.secret");
        case "shape":
          return t("botSettings.advanced.parts");
        default:
          return plain(value);
      }
    },
    { plain },
  );
}

/** The page where an owned setting is changed, by the action that owns it; null where there is none. */
function pageOf(action: string, botId: string): LinkProps | null {
  const params = { botId };
  const [area] = action.split(".");
  if (action === "company.setPolicy") return { to: "/company/policy" };
  if (action === "accounts.signInStart") return { to: "/settings/models" };
  switch (area) {
    case "accounts":
      return { to: "/settings/models" };
    case "models":
    case "bots":
    case "voice":
      return { to: "/bots/$botId/about", params };
    case "abilities":
      return { to: "/bots/$botId/abilities", params };
    case "memory":
      return { to: "/bots/$botId/memory", params };
    case "computer":
      return { to: "/bots/$botId/computer", params };
    case "messaging":
      return { to: "/bots/$botId/messaging", params };
    case "connections":
      return { to: "/bots/$botId/connections", params };
    case "routines":
      return { to: "/bots/$botId/routines", params };
    case "passwords":
      return { to: "/bots/$botId/passwords", params };
    default:
      return null;
  }
}

/** Why a setting is not changed here, and the way to where it is. */
function HeldNote({ botId, held }: { botId: string; held: SettingHeld }) {
  const { t } = useTranslation();
  const page =
    held.by === "action"
      ? pageOf(held.action, botId)
      : held.by === "secret"
        ? pageOf("passwords.addKey", botId)
        : null;
  return (
    <div className="space-y-5">
      <p className="text-subhead text-pretty text-ink-2">
        {held.by === "guard"
          ? t(`botSettings.advanced.guard.${held.guard}`)
          : t(`botSettings.advanced.held.${held.by}`)}
      </p>
      {page ? (
        <Link {...page} data-action="open-page" className={buttonVariants({ size: "lg" })}>
          {t("botSettings.advanced.openPage")}
        </Link>
      ) : null}
    </div>
  );
}

/** A value as the form's text: a list one per line, nothing for an empty one. */
const typedOf = (value: unknown): string =>
  Array.isArray(value) ? value.join("\n") : value === null ? "" : String(value);

/** What the typed text means for a setting of Hermes's `type`; undefined when it is not one. */
function valueOf(setting: HermesSettingView, typed: string): SettingValue | undefined {
  const text = typed.trim();
  const number = text === "" ? Number.NaN : Number(text);
  switch (setting.type) {
    case "boolean":
      return typed === "true";
    case "number":
      return Number.isFinite(number) ? number : undefined;
    case "list":
      return typed
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    case "any":
      if (text === "") return null;
      if (text === "true" || text === "false") return text === "true";
      return Number.isFinite(number) ? number : typed;
    default:
      return typed;
  }
}

function SettingForm({
  botId,
  setting,
  onSaved,
}: {
  botId: string;
  setting: HermesSettingView;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { plain } = useValueWords();
  const { save } = useSaveSetting(botId);
  const [typed, setTyped] = useState(typedOf(setting.value));
  const [wrong, setWrong] = useState(false);
  const store = (value: SettingValue) =>
    save.mutate(
      { key: setting.key, name: setting.description || setting.key, value },
      {
        onSuccess: onSaved,
      },
    );
  const choices = setting.options
    ? [...new Set([typedOf(setting.value), ...setting.options])].map((value) => ({
        value,
        label: value || t("botSettings.advanced.empty"),
      }))
    : null;
  const failure = save.isError
    ? // Hermes's own words name what it takes; they are English, as the setting's name is.
      turnedDown(save.error)
      ? `${t("botSettings.refused")} ${save.error.message}`
      : t("botSettings.failed")
    : null;
  return (
    <form
      id="setting-form"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending) return;
        const value = valueOf(setting, typed);
        setWrong(value === undefined);
        if (value !== undefined) store(value);
      }}
    >
      {setting.type === "boolean" ? (
        <Segmented
          legend={t("botSettings.advanced.value")}
          value={typed}
          options={[
            {
              value: "true",
              label: t("botSettings.advanced.on"),
              name: t("botSettings.advanced.on"),
            },
            {
              value: "false",
              label: t("botSettings.advanced.off"),
              name: t("botSettings.advanced.off"),
            },
          ]}
          onChange={setTyped}
        />
      ) : (
        <Field
          label={t("botSettings.advanced.value")}
          error={wrong ? t("botSettings.advanced.notNumber") : null}
          hint={
            setting.type === "list"
              ? t("botSettings.advanced.listHint")
              : setting.type === "any"
                ? t("botSettings.advanced.anyHint")
                : undefined
          }
        >
          {({ id, describedBy, invalid }) =>
            choices ? (
              <Select
                id={id}
                name="setting-value"
                value={typed}
                options={choices}
                onValueChange={setTyped}
                aria-describedby={describedBy}
              />
            ) : setting.type === "list" ? (
              <Textarea
                id={id}
                name="setting-value"
                dir="ltr"
                spellCheck={false}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                aria-describedby={describedBy}
              />
            ) : (
              <Input
                id={id}
                name="setting-value"
                dir="ltr"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={4000}
                inputMode={setting.type === "number" ? "decimal" : undefined}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
              />
            )
          }
        </Field>
      )}
      <p className="text-footnote text-pretty text-ink-2">
        {t("botSettings.standard", { value: plain(setting.standard) })}
      </p>
      {failure ? (
        <p role="alert" className="text-footnote text-pretty text-danger">
          {failure}
        </p>
      ) : null}
      <div className="grid gap-2">
        <Button type="submit" variant="primary" size="lg" busy={save.isPending}>
          {t("botSettings.advanced.save")}
        </Button>
        {typedOf(setting.value) === typedOf(setting.standard) ? null : (
          <Button
            variant="quiet"
            size="lg"
            data-action="reset"
            disabled={save.isPending}
            onClick={() => store(setting.standard as SettingValue)}
          >
            {t("botSettings.reset")}
          </Button>
        )}
      </div>
    </form>
  );
}
