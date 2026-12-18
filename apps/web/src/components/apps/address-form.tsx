import { nameFromAddress } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState } from "react";

import { SecretField, Segmented, TextField } from "./fields";

type SignIn = "none" | "key" | "browser";

const NAME = /^[a-z0-9][a-z0-9_.-]{0,63}$/;

function isHttpsAddress(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost");
  } catch {
    return false;
  }
}

/** Adds an app that is not in the catalog by its MCP address, open, with a key or with a sign-in. */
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
  const [appId, setAppId] = useState("");
  const [named, setNamed] = useState(false);
  const [signIn, setSignIn] = useState<SignIn>("none");
  const [key, setKey] = useState("");
  const [tried, setTried] = useState(false);

  const id = named ? appId : nameFromAddress(url);
  const urlError = tried && !isHttpsAddress(url) ? t("apps.address.invalidUrl") : null;
  const nameError = tried && !NAME.test(id) ? t("apps.address.invalidName") : null;
  const keyMissing = signIn === "key" && !key.trim();

  return (
    <form
      className="animate-rise space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!isHttpsAddress(url) || !NAME.test(id) || keyMissing || busy) return;
        onAdd({
          name: id,
          url: url.trim(),
          signIn,
          ...(signIn === "key" ? { key: key.trim() } : {}),
        });
      }}
    >
      <h2 className="text-title">{t("apps.address.title")}</h2>
      <p className="text-subhead text-ink-2">{t("apps.address.note")}</p>
      <TextField
        id="app-address"
        label={t("apps.address.url")}
        hint={t("apps.address.urlHint")}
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
        id="app-name"
        label={t("apps.address.name")}
        hint={t("apps.address.nameHint")}
        error={nameError ?? (taken ? t("apps.address.taken", { name }) : null)}
        value={id}
        onChange={(value) => {
          setNamed(true);
          setAppId(value.toLowerCase());
        }}
        autoComplete="off"
        spellCheck={false}
        maxLength={64}
        required
      />
      <Segmented
        label={t("apps.address.signIn")}
        value={signIn}
        onChange={setSignIn}
        options={[
          { value: "none", label: t("apps.address.none") },
          { value: "key", label: t("apps.address.key") },
          { value: "browser", label: t("apps.address.browser") },
        ]}
      />
      {signIn === "key" ? (
        <SecretField
          id="app-key"
          label={t("apps.address.keyLabel")}
          hint={t("apps.address.keyHint", { name })}
          error={tried && keyMissing ? t("apps.field.required") : null}
          value={key}
          onChange={setKey}
          maxLength={8192}
          required
        />
      ) : null}
      <Button type="submit" variant="primary" size="lg" disabled={busy}>
        {busy ? t("apps.address.adding") : t("apps.address.add")}
      </Button>
    </form>
  );
}
