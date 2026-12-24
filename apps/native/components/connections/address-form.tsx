import { nameFromAddress } from "@novogent/core";
import { connectionAddressProblems } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { View } from "react-native";

import { SecretField, TextField } from "./fields";

type SignIn = "none" | "key" | "browser";

/** Adds a connection that is not in the catalog by its MCP address, open, with a key or a sign-in. */
export function AddressForm({
  name,
  busy,
  taken,
  onAdd,
}: {
  name: string;
  busy: boolean;
  taken: boolean;
  onAdd: (input: { name: string; url: string; signIn: SignIn; key?: string }) => void;
}) {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [named, setNamed] = useState(false);
  const [signIn, setSignIn] = useState<SignIn>("none");
  const [key, setKey] = useState("");
  const [tried, setTried] = useState(false);

  const id = named ? connectionId : nameFromAddress(url);
  const wrong = connectionAddressProblems({ url, name: id });
  const keyMissing = signIn === "key" && !key.trim();
  const submit = () => {
    setTried(true);
    if (wrong.url || wrong.name || keyMissing || busy) return;
    onAdd({
      name: id,
      url: url.trim(),
      signIn,
      ...(signIn === "key" ? { key: key.trim() } : {}),
    });
  };

  return (
    <>
      <Text size="subhead" tone="ink-2" className="px-1">
        {t("connections.address.note")}
      </Text>
      <Card className="gap-5 p-4">
        <TextField
          id="connection-address"
          label={t("connections.address.url")}
          hint={t("connections.address.urlHint")}
          error={tried && wrong.url ? t("connections.address.invalidUrl") : null}
          value={url}
          onChange={setUrl}
          keyboardType="url"
          autoComplete="off"
          maxLength={2048}
        />
        <TextField
          id="connection-name"
          label={t("connections.address.name")}
          hint={t("connections.address.nameHint")}
          error={
            tried && wrong.name
              ? t("connections.address.invalidName")
              : taken
                ? t("connections.address.taken", { name })
                : null
          }
          value={id}
          onChange={(value) => {
            setNamed(true);
            setConnectionId(value.toLowerCase());
          }}
          autoComplete="off"
          maxLength={64}
        />
        <View className="gap-1.5">
          <Text size="subhead" strong>
            {t("connections.address.signIn")}
          </Text>
          <Segmented
            legend={t("connections.address.signIn")}
            value={signIn}
            onChange={setSignIn}
            options={[
              { value: "none", label: t("connections.address.none") },
              { value: "key", label: t("connections.address.key") },
              { value: "browser", label: t("connections.address.browser") },
            ]}
          />
        </View>
        {signIn === "key" ? (
          <SecretField
            id="connection-key"
            label={t("connections.address.keyLabel")}
            hint={t("connections.address.keyHint", { name })}
            error={tried && keyMissing ? t("connections.field.required") : null}
            value={key}
            onChange={setKey}
            maxLength={8192}
          />
        ) : null}
      </Card>
      <Button testID="connection-add" variant="primary" size="lg" busy={busy} onPress={submit}>
        {busy ? t("connections.address.adding") : t("connections.address.add")}
      </Button>
    </>
  );
}
