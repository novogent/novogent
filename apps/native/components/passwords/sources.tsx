import type { PasswordFailure, PasswordSource } from "@novogent/api/schemas/passwords";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Switch } from "@novogent/ui-native/components/switch";
import { useState } from "react";
import { View } from "react-native";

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
    <ListGroup title={t("passwords.sources.title")} footer={t("passwords.sources.note", { name })}>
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
    </ListGroup>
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
  const unlock = () => {
    if (!password || busy) return;
    void onUnlock(password).then((result) => {
      setFailure(result);
      if (!result) setPassword("");
    });
  };

  return (
    <View testID={`source-${source.name}`}>
      <Row
        title={source.displayName}
        subtitle={state}
        trailing={
          <>
            {source.enabled && source.unlocked ? (
              <Button size="sm" disabled={busy} onPress={onLock}>
                {t("passwords.sources.lock")}
              </Button>
            ) : null}
            <Switch
              checked={source.enabled}
              disabled={!source.installed || busy}
              onCheckedChange={onEnable}
              label={t("passwords.sources.use", { source: source.displayName })}
            />
          </>
        }
      />
      {source.installed && source.enabled && !source.unlocked ? (
        <View className="gap-3 px-4 pb-4">
          <SecretField
            id={`unlock-${source.name}`}
            label={t("passwords.sources.masterPassword", { source: source.displayName })}
            hint={t("passwords.sources.masterNote")}
            error={failure ? t(`passwords.failure.${failure}`) : null}
            value={password}
            onChange={setPassword}
            onSubmitEditing={unlock}
            maxLength={1024}
          />
          <Button variant="primary" disabled={!password} busy={busy} onPress={unlock}>
            {busy ? t("passwords.sources.unlocking") : t("passwords.sources.unlock")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
