import type { HermesSettingView, SettingHeld } from "@novogent/api/schemas/hermes-settings";
import { heldPage } from "@novogent/core";
import { useSettingForm, useSettingSearch, useValueWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ButtonRow, ListGroup } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";

import { useSaveSetting } from "./save";

/** Every other setting of Hermes, found by its words and shown with Hermes's own name for it. */
export function AdvancedSettings({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const valueWords = useValueWords();
  const { typed, setTyped, asked, list, settings, found } = useSettingSearch(botId);
  const [picked, setPicked] = useState<HermesSettingView | null>(null);
  const [open, setOpen] = useState(false);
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
              detail={valueWords.row(setting)}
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

/** Why a setting is not changed here, and the way to where it is. */
function HeldNote({ botId, held }: { botId: string; held: SettingHeld }) {
  const { t } = useTranslation();
  const page = heldPage(held);
  return (
    <div className="space-y-5">
      <p className="text-subhead text-pretty text-ink-2">
        {held.by === "guard"
          ? t(`botSettings.advanced.guard.${held.guard}`)
          : t(`botSettings.advanced.held.${held.by}`)}
      </p>
      {page ? (
        <Link
          to={page}
          params={{ botId }}
          data-action="open-page"
          className={buttonVariants({ size: "lg" })}
        >
          {t("botSettings.advanced.openPage")}
        </Link>
      ) : null}
    </div>
  );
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
  const form = useSettingForm(useSaveSetting(botId), setting, onSaved);
  const { typed, setTyped, choices, busy, reset } = form;
  return (
    <form
      id="setting-form"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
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
        <Field label={t("botSettings.advanced.value")} error={form.error} hint={form.hint}>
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
      <p className="text-footnote text-pretty text-ink-2">{form.standard}</p>
      {form.failure ? (
        <p role="alert" className="text-footnote text-pretty text-danger">
          {form.failure}
        </p>
      ) : null}
      <div className="grid gap-2">
        <Button type="submit" variant="primary" size="lg" busy={busy}>
          {t("botSettings.advanced.save")}
        </Button>
        {reset ? (
          <Button variant="quiet" size="lg" data-action="reset" disabled={busy} onClick={reset}>
            {t("botSettings.reset")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
