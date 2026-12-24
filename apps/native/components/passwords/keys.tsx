import type { BotKey } from "@novogent/api/schemas/passwords";
import { useAddKey, useBotKeys } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Card, ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { SecretField, TextField } from "@/components/connections/fields";
import { useShell } from "@/components/shell/shell-context";

import { AskRemove } from "./ask-remove";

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
    <View testID="bot-keys" className="gap-3">
      {keys.isPending ? (
        <ListSkeleton rows={2} />
      ) : keys.isError ? (
        <LoadError message={t("passwords.keys.loadError")} onRetry={() => void keys.refetch()} />
      ) : (
        <ListGroup title={t("passwords.keys.title")} footer={t("passwords.keys.note", { name })}>
          {keys.data.length === 0 ? (
            <Text size="subhead" tone="ink-2" className="px-4 py-3">
              {t("passwords.keys.empty", { name })}
            </Text>
          ) : (
            keys.data.map((key) => (
              <KeyRow
                key={key.name}
                item={key}
                title={store.titleOf(key)}
                details={store.details(key)}
                busy={store.busy(key)}
                onReplace={(value) => store.replace(key, value)}
                onRemove={() => store.remove(key)}
              />
            ))
          )}
        </ListGroup>
      )}
      <AddKey botId={botId} name={name} />
    </View>
  );
}

/** Adds a key under a name the person chooses; the Bot's commands and scripts read it by that name. */
function AddKey({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const managesEvery = useShell().roster.rows.every((row) => row.can.manage);
  const form = useAddKey(botId);

  if (!form.open)
    return (
      <View className="items-start">
        <Button testID="bot-key-add" icon={Plus} onPress={form.show}>
          {t("passwords.keys.add")}
        </Button>
      </View>
    );
  return (
    <Card className="gap-4 p-4">
      <TextField
        id="bot-key-name"
        label={t("passwords.keys.name")}
        hint={t("passwords.keys.nameHint")}
        error={form.problem}
        value={form.keyName}
        onChange={form.setKeyName}
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={64}
        autoFocus
      />
      <SecretField
        id="bot-key-value"
        label={t("passwords.keys.value")}
        hint={t("passwords.keys.commandsNote", { name })}
        value={form.value}
        onChange={form.setValue}
        maxLength={8192}
      />
      {managesEvery ? (
        <View className="flex-row items-center justify-between gap-3 px-1">
          <Text size="subhead" className="shrink">
            {t("passwords.keys.everyBot")}
          </Text>
          <Switch
            testID="bot-key-every"
            checked={form.everyBot}
            onCheckedChange={form.setEveryBot}
            label={t("passwords.keys.everyBot")}
          />
        </View>
      ) : null}
      <View className="flex-row flex-wrap gap-2">
        <Button testID="bot-key-save" variant="primary" disabled={!form.ready} onPress={form.save}>
          {t("passwords.keys.save")}
        </Button>
        <Button onPress={form.close}>{t("passwords.form.cancel")}</Button>
      </View>
    </Card>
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
  const close = () => {
    setValue("");
    setMode("idle");
  };
  const replace = () => {
    if (!value.trim() || busy) return;
    void onReplace(value).then((ok) => {
      if (ok) close();
    });
  };

  return (
    <View testID={`key-${item.name}`}>
      <Row
        leading={<Tile icon={KeyRound} />}
        title={title}
        subtitle={details}
        trailing={
          mode === "idle" ? (
            <View className="flex-row">
              <IconButton
                testID={`key-replace-${item.name}`}
                icon={Pencil}
                label={t("passwords.keys.replace", { what: title })}
                onPress={() => setMode("replace")}
              />
              <IconButton
                testID={`key-remove-${item.name}`}
                icon={Trash2}
                label={t("passwords.keys.remove", { what: title })}
                onPress={() => setMode("remove")}
              />
            </View>
          ) : undefined
        }
      />
      {mode === "replace" ? (
        <View className="gap-3 px-4 pb-4">
          <SecretField
            id={`key-value-${item.name}`}
            label={t("passwords.keys.newValue", { what: title })}
            value={value}
            onChange={setValue}
            onSubmitEditing={replace}
            maxLength={8192}
            autoFocus
          />
          <View className="flex-row flex-wrap gap-2">
            <Button variant="primary" disabled={!value.trim()} busy={busy} onPress={replace}>
              {t("passwords.keys.save")}
            </Button>
            <Button onPress={close}>{t("passwords.form.cancel")}</Button>
          </View>
        </View>
      ) : null}
      {mode === "remove" ? (
        <AskRemove
          note={t("passwords.keys.removeNote", { what: title })}
          confirm={t("passwords.keys.removeConfirm")}
          busy={busy}
          onRemove={onRemove}
          onCancel={close}
        />
      ) : null}
    </View>
  );
}
