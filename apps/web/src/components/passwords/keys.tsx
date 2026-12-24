import type { BotKey } from "@novogent/api/schemas/passwords";
import { useAddKey, useBotKeys } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { SecretField, TextField } from "@/components/connections/fields";
import { EmptyState, ListSkeleton, Notice } from "@/components/states";
import { useShell } from "@/components/shell/shell-context";

/**
 * The keys a Bot holds, from Hermes's credential store: what each one opens and never its value.
 * Connections and services save theirs; a person adds one by name for the Bot's commands. A key is
 * replaced or removed here; a removed key cannot come back, so its row asks once before it goes.
 */
export function BotKeys({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const store = useBotKeys(botId);
  const { keys } = store;

  return (
    // ListGroup's look, with the fixed ids the connections check reads the list and its states by.
    <section aria-labelledby="bot-keys" id="bot-keys-section" className="space-y-2">
      <h2 id="bot-keys" className="px-4 text-footnote font-semibold text-ink-2">
        {t("passwords.keys.title")}
      </h2>
      {keys.isPending ? (
        <ListSkeleton rows={2} />
      ) : keys.isError ? (
        <Notice
          id="bot-keys-error"
          role="alert"
          tone="warning"
          action={
            <Button variant="accent" size="sm" onClick={() => void keys.refetch()}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("passwords.keys.loadError")}
        </Notice>
      ) : keys.data.length === 0 ? (
        <EmptyState id="bot-keys-empty">{t("passwords.keys.empty", { name })}</EmptyState>
      ) : (
        <ul id="bot-keys-list" className="card overflow-hidden">
          {keys.data.map((key) => (
            <KeyRow
              key={key.name}
              item={key}
              title={store.titleOf(key)}
              details={store.details(key)}
              busy={store.busy(key)}
              onReplace={(value) => store.replace(key, value)}
              onRemove={() => store.remove(key)}
            />
          ))}
        </ul>
      )}
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("passwords.keys.note", { name })}
      </p>
      <AddKey botId={botId} name={name} />
    </section>
  );
}

/** Adds a key under a name the person chooses; the Bot's commands and scripts read it by that name. */
function AddKey({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const managesEvery = useShell().roster.rows.every((row) => row.can.manage);
  const form = useAddKey(botId);
  // Closing the form, saved or not, puts focus back on the button that opened it.
  const opened = useRef(false);
  const refocus = (node: HTMLButtonElement | null) => {
    if (!node || !opened.current) return;
    opened.current = false;
    node.focus();
  };

  if (!form.open)
    return (
      <div className="px-4">
        <Button
          id="bot-key-add"
          ref={refocus}
          onClick={() => {
            opened.current = true;
            form.show();
          }}
        >
          <Plus aria-hidden />
          {t("passwords.keys.add")}
        </Button>
      </div>
    );
  return (
    <form
      id="bot-key-form"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
    >
      <TextField
        id="bot-key-name"
        label={t("passwords.keys.name")}
        hint={t("passwords.keys.nameHint")}
        error={form.problem}
        value={form.keyName}
        onChange={form.setKeyName}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={64}
        autoFocus
      />
      <SecretField
        id="bot-key-value"
        label={t("passwords.keys.value")}
        hint={t("passwords.keys.commandsNote", { name })}
        value={form.value}
        onChange={form.setValue}
        autoComplete="off"
        maxLength={8192}
      />
      {managesEvery ? (
        <div className="flex min-h-11 items-center justify-between gap-3 card py-2 ps-4 pe-3">
          <span className="text-body">{t("passwords.keys.everyBot")}</span>
          <Switch
            id="bot-key-every"
            checked={form.everyBot}
            onCheckedChange={form.setEveryBot}
            label={t("passwords.keys.everyBot")}
          />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2 px-4">
        <Button type="submit" variant="primary" disabled={!form.ready}>
          {t("passwords.keys.save")}
        </Button>
        <Button onClick={form.close}>{t("passwords.form.cancel")}</Button>
      </div>
    </form>
  );
}

function KeyRow({
  item,
  title,
  details,
  busy,
  onReplace,
  onRemove,
}: {
  item: BotKey;
  title: string;
  details: string;
  busy: boolean;
  onReplace: (value: string) => Promise<boolean>;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"idle" | "replace" | "remove">("idle");
  const [value, setValue] = useState("");
  // Closing the inline form or the question puts focus back on the button that opened it.
  const returnTo = useRef<"replace" | "remove" | null>(null);
  const close = () => {
    returnTo.current = mode === "idle" ? null : mode;
    setValue("");
    setMode("idle");
  };
  const refocus = (which: "replace" | "remove") => (node: HTMLButtonElement | null) => {
    if (!node || returnTo.current !== which) return;
    returnTo.current = null;
    node.focus();
  };

  return (
    <li data-key={item.name} className="not-first:separator-t">
      <div className="flex min-h-15 items-center gap-3 py-2 ps-4 pe-2">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-md bg-fill-2 text-ink-2"
        >
          <KeyRound className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{title}</span>
          <span className="block truncate text-footnote text-ink-2">{details}</span>
        </span>
        {mode === "idle" ? (
          <>
            <button
              type="button"
              data-action="replace"
              ref={refocus("replace")}
              onClick={() => setMode("replace")}
              aria-label={t("passwords.keys.replace", { what: title })}
              title={t("passwords.keys.replace", { what: title })}
              className={iconButtonVariants({ size: "md" })}
            >
              <Pencil aria-hidden />
            </button>
            <button
              type="button"
              data-action="remove"
              ref={refocus("remove")}
              onClick={() => setMode("remove")}
              aria-label={t("passwords.keys.remove", { what: title })}
              title={t("passwords.keys.remove", { what: title })}
              className={iconButtonVariants({ size: "md" })}
            >
              <Trash2 aria-hidden />
            </button>
          </>
        ) : null}
      </div>
      {mode === "replace" ? (
        <form
          className="space-y-3 px-4 pb-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!value.trim() || busy) return;
            void onReplace(value).then((ok) => {
              if (ok) close();
            });
          }}
        >
          <SecretField
            id={`key-${item.name}`}
            label={t("passwords.keys.newValue", { what: title })}
            value={value}
            onChange={setValue}
            autoComplete="off"
            maxLength={8192}
            autoFocus
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={!value.trim() || busy}>
              {t("passwords.keys.save")}
            </Button>
            <Button onClick={close}>{t("passwords.form.cancel")}</Button>
          </div>
        </form>
      ) : null}
      {mode === "remove" ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3" role="group">
          <p className="w-full text-footnote text-ink-2">
            {t("passwords.keys.removeNote", { what: title })}
          </p>
          <Button variant="danger" data-action="confirm-remove" disabled={busy} onClick={onRemove}>
            {t("passwords.keys.removeConfirm")}
          </Button>
          <Button onClick={close} autoFocus>
            {t("passwords.form.cancel")}
          </Button>
        </div>
      ) : null}
    </li>
  );
}
