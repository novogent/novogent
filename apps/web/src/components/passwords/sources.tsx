import type { PasswordFailure, PasswordSource } from "@novogent/api/schemas/passwords";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useState } from "react";

import { SecretField } from "@/components/connections/fields";

/** Password managers on the server the Bot may read logins from: on or off, and lock or unlock. */
export function PasswordSources({
  name,
  sources,
  busy,
  onEnable,
  onUnlock,
  onLock,
}: {
  name: string;
  sources: PasswordSource[];
  busy: string | null;
  onEnable: (source: string, enabled: boolean) => void;
  onUnlock: (source: string, password: string) => Promise<PasswordFailure | null>;
  onLock: (source: string) => void;
}) {
  const { t } = useTranslation();
  const external = sources.filter((source) => source.needsUnlock);
  if (external.length === 0) return null;
  return (
    // ListGroup's look with a fixed heading id, which the passwords check finds the section by.
    <section aria-labelledby="password-sources" className="space-y-2">
      <h2 id="password-sources" className="px-4 text-footnote font-semibold text-ink-2">
        {t("passwords.sources.title")}
      </h2>
      <ul className="card overflow-hidden">
        {external.map((source) => (
          <Source
            key={source.name}
            source={source}
            busy={busy === source.name}
            onEnable={(enabled) => onEnable(source.name, enabled)}
            onUnlock={(password) => onUnlock(source.name, password)}
            onLock={() => onLock(source.name)}
          />
        ))}
      </ul>
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("passwords.sources.note", { name })}
      </p>
    </section>
  );
}

function Source({
  source,
  busy,
  onEnable,
  onUnlock,
  onLock,
}: {
  source: PasswordSource;
  busy: boolean;
  onEnable: (enabled: boolean) => void;
  onUnlock: (password: string) => Promise<PasswordFailure | null>;
  onLock: () => void;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<PasswordFailure | null>(null);
  const state = !source.installed
    ? t("passwords.sources.notInstalled")
    : !source.enabled
      ? t("passwords.sources.off")
      : source.unlocked
        ? t("passwords.sources.unlocked")
        : t("passwords.sources.locked");

  return (
    <li className="not-first:separator-t">
      <div className="flex min-h-15 items-center gap-3 py-2 ps-4 pe-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{source.displayName}</span>
          <span className="block truncate text-footnote text-ink-2">{state}</span>
        </span>
        {source.enabled && source.unlocked ? (
          <Button size="sm" disabled={busy} onClick={onLock}>
            {t("passwords.sources.lock")}
          </Button>
        ) : null}
        <Switch
          checked={source.enabled}
          disabled={!source.installed || busy}
          onCheckedChange={onEnable}
          label={t("passwords.sources.use", { source: source.displayName })}
        />
      </div>
      {source.installed && source.enabled && !source.unlocked ? (
        <form
          className="space-y-3 px-4 pb-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!password || busy) return;
            void onUnlock(password).then((result) => {
              setFailure(result);
              if (!result) setPassword("");
            });
          }}
        >
          <SecretField
            id={`unlock-${source.name}`}
            label={t("passwords.sources.masterPassword", { source: source.displayName })}
            hint={t("passwords.sources.masterNote")}
            error={failure ? t(`passwords.failure.${failure}`) : null}
            value={password}
            onChange={setPassword}
            autoComplete="off"
            maxLength={1024}
          />
          <Button type="submit" variant="primary" disabled={!password || busy}>
            {busy ? t("passwords.sources.unlocking") : t("passwords.sources.unlock")}
          </Button>
        </form>
      ) : null}
    </li>
  );
}
