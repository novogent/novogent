import type { NewPassword } from "@novogent/api/schemas/passwords";
import { cardDigits, cardLabel, expiryYears, isCardNumber, isSite, siteName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { useState } from "react";

import { SecretField, Segmented, TextField } from "@/components/connections/fields";

type Kind = NewPassword["kind"];
type IdentifierType = "email" | "phone" | "username";

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));

/**
 * Adds a login, a card or an address. The person types their own values; they go to the server
 * once and from there straight into each chosen Bot's vault, and are never shown back.
 */
export function AddPasswordForm({
  name,
  others,
  saving,
  onSave,
  onCancel,
}: {
  name: string;
  others: { id: string; name: string }[];
  saving: boolean;
  onSave: (item: NewPassword, alsoFor: string[]) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<Kind>("login");
  const [tried, setTried] = useState(false);
  const [alsoFor, setAlsoFor] = useState<string[]>([]);
  const [v, setV] = useState({
    label: "",
    site: "",
    identifierType: "email" as IdentifierType,
    identifier: "",
    password: "",
    codeKey: "",
    number: "",
    expMonth: "",
    expYear: "",
    cvc: "",
    holder: "",
    postalCode: "",
    line1: "",
    line2: "",
    city: "",
    region: "",
    country: "",
  });
  const field = (key: keyof typeof v) => (value: string) =>
    setV((all) => ({ ...all, [key]: value }));
  const need = (value: string) => (tried && !value.trim() ? t("passwords.form.required") : null);
  const siteError = tried && !isSite(v.site) ? t("passwords.form.invalidSite") : null;
  const numberError =
    tried && kind === "card" && !isCardNumber(v.number) ? t("passwords.form.invalidNumber") : null;

  const build = (): NewPassword | null => {
    if (!isSite(v.site)) return null;
    const site = v.site.trim();
    const label = v.label.trim();
    if (kind === "login") {
      if (!v.identifier.trim() || !v.password) return null;
      return {
        kind,
        label: label || siteName(site) || site,
        site,
        identifierType: v.identifierType,
        identifier: v.identifier.trim(),
        password: v.password,
        ...(v.codeKey.trim() ? { codeKey: v.codeKey.trim() } : {}),
      };
    }
    if (kind === "card") {
      const number = cardDigits(v.number);
      if (!isCardNumber(number) || !v.expMonth || !v.expYear || !/^\d{3,4}$/.test(v.cvc)) {
        return null;
      }
      return {
        kind,
        label: label || cardLabel(number, t("passwords.form.cardFallback")),
        site,
        number,
        expMonth: v.expMonth,
        expYear: v.expYear,
        cvc: v.cvc,
        ...(v.holder.trim() ? { name: v.holder.trim() } : {}),
        ...(v.postalCode.trim() ? { postalCode: v.postalCode.trim() } : {}),
      };
    }
    if (!v.line1.trim() || !v.city.trim() || !v.postalCode.trim() || !v.country.trim()) {
      return null;
    }
    return {
      kind,
      label: label || v.line1.trim(),
      site,
      line1: v.line1.trim(),
      ...(v.line2.trim() ? { line2: v.line2.trim() } : {}),
      city: v.city.trim(),
      ...(v.region.trim() ? { region: v.region.trim() } : {}),
      postalCode: v.postalCode.trim(),
      country: v.country.trim(),
    };
  };

  return (
    <form
      className="animate-rise space-y-4"
      noValidate
      // The values are the person's own; the browser may offer its saved ones but never keeps these.
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        const item = build();
        if (item && !saving) onSave(item, alsoFor);
      }}
    >
      <h2 className="text-title">{t("passwords.form.title", { name })}</h2>
      <Segmented
        label={t("passwords.form.kind")}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setTried(false);
        }}
        options={[
          { value: "login", label: t("passwords.form.login") },
          { value: "card", label: t("passwords.form.card") },
          { value: "address", label: t("passwords.form.address") },
        ]}
      />

      <TextField
        id="password-site"
        label={t("passwords.form.site")}
        hint={t("passwords.form.siteHint")}
        error={siteError}
        value={v.site}
        onChange={field("site")}
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        maxLength={2048}
        required
      />

      {kind === "login" ? (
        <>
          <Segmented
            label={t("passwords.form.signsInWith")}
            value={v.identifierType}
            onChange={(next) => setV((all) => ({ ...all, identifierType: next }))}
            options={[
              { value: "email", label: t("passwords.form.email") },
              { value: "phone", label: t("passwords.form.phone") },
              { value: "username", label: t("passwords.form.username") },
            ]}
          />
          <TextField
            id="password-identifier"
            label={t(`passwords.form.${v.identifierType}`)}
            error={need(v.identifier)}
            value={v.identifier}
            onChange={field("identifier")}
            type={
              v.identifierType === "email" ? "email" : v.identifierType === "phone" ? "tel" : "text"
            }
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            maxLength={320}
            required
          />
          <SecretField
            id="password-password"
            label={t("passwords.form.password")}
            error={tried && !v.password ? t("passwords.form.required") : null}
            value={v.password}
            onChange={field("password")}
            maxLength={1024}
            required
          />
          <SecretField
            id="password-code"
            label={t("passwords.form.codeKey")}
            hint={t("passwords.form.codeKeyHint", { name })}
            value={v.codeKey}
            onChange={field("codeKey")}
            maxLength={2048}
          />
        </>
      ) : kind === "card" ? (
        <>
          <TextField
            id="password-number"
            label={t("passwords.form.number")}
            error={numberError}
            value={v.number}
            onChange={(value) => field("number")(value.replace(/[^\d ]+/g, ""))}
            inputMode="numeric"
            autoComplete="off"
            maxLength={23}
            required
          />
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 px-4 text-footnote font-semibold text-ink-2">
              {t("passwords.form.expiry")}
            </legend>
            <ExpiryChoice
              id="password-month"
              label={t("passwords.form.month")}
              value={v.expMonth}
              onChange={field("expMonth")}
              options={MONTHS}
              error={need(v.expMonth)}
            />
            <ExpiryChoice
              id="password-year"
              label={t("passwords.form.year")}
              value={v.expYear}
              onChange={field("expYear")}
              options={expiryYears(new Date())}
              error={need(v.expYear)}
            />
          </fieldset>
          <SecretField
            id="password-cvc"
            label={t("passwords.form.cvc")}
            error={tried && !/^\d{3,4}$/.test(v.cvc) ? t("passwords.form.required") : null}
            value={v.cvc}
            onChange={(value) => field("cvc")(value.replace(/\D+/g, ""))}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            required
          />
          <TextField
            id="password-holder"
            label={t("passwords.form.holder")}
            hint={t("passwords.form.optional")}
            value={v.holder}
            onChange={field("holder")}
            autoComplete="off"
            maxLength={120}
          />
          <TextField
            id="password-card-postal"
            label={t("passwords.form.postalCode")}
            hint={t("passwords.form.optional")}
            value={v.postalCode}
            onChange={field("postalCode")}
            autoComplete="off"
            maxLength={20}
          />
          <p className="px-4 text-footnote text-ink-2">{t("passwords.form.cardNote")}</p>
        </>
      ) : (
        <>
          <TextField
            id="password-line1"
            label={t("passwords.form.line1")}
            error={need(v.line1)}
            value={v.line1}
            onChange={field("line1")}
            autoComplete="off"
            maxLength={200}
            required
          />
          <TextField
            id="password-line2"
            label={t("passwords.form.line2")}
            value={v.line2}
            onChange={field("line2")}
            autoComplete="off"
            maxLength={200}
          />
          <TextField
            id="password-city"
            label={t("passwords.form.city")}
            error={need(v.city)}
            value={v.city}
            onChange={field("city")}
            autoComplete="off"
            maxLength={120}
            required
          />
          <TextField
            id="password-region"
            label={t("passwords.form.region")}
            value={v.region}
            onChange={field("region")}
            autoComplete="off"
            maxLength={120}
          />
          <TextField
            id="password-postal"
            label={t("passwords.form.postalCode")}
            error={need(v.postalCode)}
            value={v.postalCode}
            onChange={field("postalCode")}
            autoComplete="off"
            maxLength={20}
            required
          />
          <TextField
            id="password-country"
            label={t("passwords.form.country")}
            error={need(v.country)}
            value={v.country}
            onChange={field("country")}
            autoComplete="off"
            maxLength={120}
            required
          />
        </>
      )}

      <TextField
        id="password-label"
        label={t("passwords.form.label")}
        hint={t("passwords.form.labelHint")}
        value={v.label}
        onChange={field("label")}
        autoComplete="off"
        maxLength={120}
      />

      {others.length > 0 ? (
        <fieldset>
          <legend className="mb-2 px-4 text-footnote font-semibold text-ink-2">
            {t("passwords.form.alsoFor")}
          </legend>
          <div className="flex flex-wrap gap-2">
            {others.map((bot) => {
              const on = alsoFor.includes(bot.id);
              return (
                <label
                  key={bot.id}
                  className={`pressable flex h-11 cursor-pointer items-center rounded-full px-4 text-subhead font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring ${on ? "bg-accent text-accent-ink" : "bg-fill-2"}`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setAlsoFor((all) =>
                        on ? all.filter((id) => id !== bot.id) : [...all, bot.id],
                      )
                    }
                    className="sr-only"
                  />
                  {bot.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-2 pt-2 sm:flex-row-reverse">
        <Button type="submit" variant="primary" size="lg" disabled={saving} className="flex-1">
          {saving ? t("passwords.form.saving") : t("passwords.form.save")}
        </Button>
        <Button size="lg" onClick={onCancel} className="flex-1">
          {t("passwords.form.cancel")}
        </Button>
      </div>
    </form>
  );
}

/** A month or a year of a card's expiry; empty until the person picks one. */
function ExpiryChoice({
  id,
  label,
  value,
  onChange,
  options,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  error: string | null;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Select
        id={id}
        value={value || null}
        placeholder={label}
        onValueChange={onChange}
        options={options.map((option) => ({ value: option, label: option }))}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="tabular-nums"
      />
      {error ? (
        <p id={`${id}-error`} className="px-4 text-footnote text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
