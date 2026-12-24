import { nameFromAddress } from "@novogent/core";
import { connectionAddressProblems } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState } from "react";

import { SecretField, Segmented, TextField } from "./fields";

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
  const urlError = tried && wrong.url ? t("connections.address.invalidUrl") : null;
  const nameError = tried && wrong.name ? t("connections.address.invalidName") : null;
  const keyMissing = signIn === "key" && !key.trim();

  return (
    <form
      className="animate-rise space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (wrong.url || wrong.name || keyMissing || busy) return;
        onAdd({
          name: id,
          url: url.trim(),
          signIn,
          ...(signIn === "key" ? { key: key.trim() } : {}),
        });
      }}
    >
      <h2 className="font-heading text-title">{t("connections.address.title")}</h2>
      <p className="text-subhead text-ink-2">{t("connections.address.note")}</p>
      <TextField
        id="connection-address"
        label={t("connections.address.url")}
        hint={t("connections.address.urlHint")}
        error={urlError}
        value={url}
        onChange={setUrl}
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        maxLength={2048}
        required
      />
      <TextField
        id="connection-name"
        label={t("connections.address.name")}
        hint={t("connections.address.nameHint")}
        error={nameError ?? (taken ? t("connections.address.taken", { name }) : null)}
        value={id}
        onChange={(value) => {
          setNamed(true);
          setConnectionId(value.toLowerCase());
        }}
        autoComplete="off"
        spellCheck={false}
        maxLength={64}
        required
      />
      <Segmented
        label={t("connections.address.signIn")}
        value={signIn}
        onChange={setSignIn}
        options={[
          { value: "none", label: t("connections.address.none") },
          { value: "key", label: t("connections.address.key") },
          { value: "browser", label: t("connections.address.browser") },
        ]}
      />
      {signIn === "key" ? (
        <SecretField
          id="connection-key"
          label={t("connections.address.keyLabel")}
          hint={t("connections.address.keyHint", { name })}
          error={tried && keyMissing ? t("connections.field.required") : null}
          value={key}
          onChange={setKey}
          maxLength={8192}
          required
        />
      ) : null}
      <Button type="submit" variant="primary" size="lg" disabled={busy}>
        {busy ? t("connections.address.adding") : t("connections.address.add")}
      </Button>
    </form>
  );
}
