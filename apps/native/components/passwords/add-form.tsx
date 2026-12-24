import type { NewPassword } from "@novogent/api/schemas/passwords";
import { expiryYears } from "@novogent/core";
import { useSavedPasswordForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { SecretField, TextField } from "@/components/connections/fields";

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
  const form = useSavedPasswordForm(onSave);
  const { kind, values: v, need, alsoFor } = form;
  type Key = Exclude<keyof typeof v, "identifierType">;
  const bind = (key: Key) => ({
    value: v[key],
    onChange: (value: string) => form.set(key, value),
    autoComplete: "off" as const,
  });

  return (
    <View testID="password-form" className="gap-4">
      <Segmented
        surface="ground"
        legend={t("passwords.form.kind")}
        value={kind}
        onChange={form.setKind}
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
        error={form.siteProblem}
        {...bind("site")}
        keyboardType="url"
        maxLength={2048}
      />

      {kind === "login" ? (
        <>
          <Segmented
            surface="ground"
            legend={t("passwords.form.signsInWith")}
            value={v.identifierType}
            onChange={(next) => form.set("identifierType", next)}
            options={[
              { value: "email", label: t("passwords.form.email") },
              { value: "phone", label: t("passwords.form.phone") },
              { value: "username", label: t("passwords.form.username") },
            ]}
          />
          <TextField
            id="password-identifier"
            label={t(`passwords.form.${v.identifierType}`)}
            error={need("identifier")}
            {...bind("identifier")}
            keyboardType={
              v.identifierType === "email"
                ? "email-address"
                : v.identifierType === "phone"
                  ? "phone-pad"
                  : "default"
            }
            maxLength={320}
          />
          <SecretField
            id="password-password"
            label={t("passwords.form.password")}
            error={form.passwordProblem}
            {...bind("password")}
            maxLength={1024}
          />
          <SecretField
            id="password-code"
            label={t("passwords.form.codeKey")}
            hint={t("passwords.form.codeKeyHint", { name })}
            {...bind("codeKey")}
            maxLength={2048}
          />
        </>
      ) : kind === "card" ? (
        <>
          <TextField
            id="password-number"
            label={t("passwords.form.number")}
            error={form.numberProblem}
            {...bind("number")}
            onChange={(value) => form.set("number", value.replace(/[^\d ]+/g, ""))}
            keyboardType="number-pad"
            maxLength={23}
          />
          <View accessibilityLabel={t("passwords.form.expiry")} className="gap-3">
            <ExpiryChoice
              id="password-month"
              label={`${t("passwords.form.expiry")}, ${t("passwords.form.month")}`}
              placeholder={t("passwords.form.month")}
              value={v.expMonth}
              onChange={(value) => form.set("expMonth", value)}
              options={MONTHS}
              error={need("expMonth")}
            />
            <ExpiryChoice
              id="password-year"
              label={`${t("passwords.form.expiry")}, ${t("passwords.form.year")}`}
              placeholder={t("passwords.form.year")}
              value={v.expYear}
              onChange={(value) => form.set("expYear", value)}
              options={expiryYears(new Date())}
              error={need("expYear")}
            />
          </View>
          <SecretField
            id="password-cvc"
            label={t("passwords.form.cvc")}
            error={form.cvcProblem}
            {...bind("cvc")}
            onChange={(value) => form.set("cvc", value.replace(/\D+/g, ""))}
            keyboardType="number-pad"
            maxLength={4}
          />
          <TextField
            id="password-holder"
            label={t("passwords.form.holder")}
            hint={t("passwords.form.optional")}
            {...bind("holder")}
            autoCapitalize="words"
            maxLength={120}
          />
          <TextField
            id="password-card-postal"
            label={t("passwords.form.postalCode")}
            hint={t("passwords.form.optional")}
            {...bind("postalCode")}
            maxLength={20}
          />
          <Text size="footnote" tone="ink-2" className="px-1">
            {t("passwords.form.cardNote")}
          </Text>
        </>
      ) : (
        <>
          <TextField
            id="password-line1"
            label={t("passwords.form.line1")}
            error={need("line1")}
            {...bind("line1")}
            autoCapitalize="words"
            maxLength={200}
          />
          <TextField
            id="password-line2"
            label={t("passwords.form.line2")}
            {...bind("line2")}
            autoCapitalize="words"
            maxLength={200}
          />
          <TextField
            id="password-city"
            label={t("passwords.form.city")}
            error={need("city")}
            {...bind("city")}
            autoCapitalize="words"
            maxLength={120}
          />
          <TextField
            id="password-region"
            label={t("passwords.form.region")}
            {...bind("region")}
            autoCapitalize="words"
            maxLength={120}
          />
          <TextField
            id="password-postal"
            label={t("passwords.form.postalCode")}
            error={need("postalCode")}
            {...bind("postalCode")}
            maxLength={20}
          />
          <TextField
            id="password-country"
            label={t("passwords.form.country")}
            error={need("country")}
            {...bind("country")}
            autoCapitalize="words"
            maxLength={120}
          />
        </>
      )}

      <TextField
        id="password-label"
        label={t("passwords.form.label")}
        hint={t("passwords.form.labelHint")}
        {...bind("label")}
        autoCapitalize="sentences"
        maxLength={120}
      />

      {others.length > 0 ? (
        <ListGroup title={t("passwords.form.alsoFor")}>
          {others.map((bot) => (
            <Row
              key={bot.id}
              title={bot.name}
              trailing={
                <Switch
                  testID={`also-for-${bot.id}`}
                  checked={alsoFor.includes(bot.id)}
                  label={`${t("passwords.form.alsoFor")}, ${bot.name}`}
                  onCheckedChange={() => form.toggleBot(bot.id)}
                />
              }
            />
          ))}
        </ListGroup>
      ) : null}

      <View className="gap-2 pt-2">
        <Button
          testID="password-save"
          variant="primary"
          size="lg"
          busy={saving}
          onPress={form.submit}
        >
          {saving ? t("passwords.form.saving") : t("passwords.form.save")}
        </Button>
        <Button testID="password-cancel" size="lg" disabled={saving} onPress={onCancel}>
          {t("passwords.form.cancel")}
        </Button>
      </View>
    </View>
  );
}

/** A month or a year of a card's expiry; empty until the person picks one. */
function ExpiryChoice({
  id,
  label,
  placeholder,
  value,
  onChange,
  options,
  error,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  error: string | null;
}) {
  return (
    <View className="gap-1.5">
      <Select
        testID={id}
        label={label}
        value={value || null}
        placeholder={placeholder}
        onChange={onChange}
        options={options.map((option) => ({ value: option, label: option }))}
      />
      {error ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
