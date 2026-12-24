import type { KeyOption } from "@novogent/api/schemas/accounts";
import { useServiceKey } from "@novogent/core/queries";
import { hostOf } from "@novogent/core/server-address";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { openBrowserAsync } from "expo-web-browser";
import { ExternalLink, Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useModelHome } from "./model-home";

/**
 * The person's own API key for a service, pasted into a masked field. It goes to Hermes through
 * the server, which tries it first; it is never shown again. A service that has a key already gets
 * this one beside it. With one service there is nothing to pick; `notHere` names the services
 * Hermes knows that cannot be set up here.
 */
export function KeyPanel({
  ways,
  notHere = [],
  onConnected,
}: {
  ways: KeyOption[];
  notHere?: string[];
  onConnected: (name: string, verified: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { home } = useModelHome();
  const [reveal, setReveal] = useState(false);
  const form = useServiceKey(home, ways, onConnected);
  const { way, value } = form;
  const page = way?.keysUrl;

  return (
    <View className="gap-4">
      {ways.length > 1 ? (
        <Select
          testID="key-service"
          label={t("accounts.key.service")}
          value={form.key}
          options={ways.map((each) => ({ value: each.key, label: each.name }))}
          onChange={form.choose}
        />
      ) : null}
      <Field
        testID="service-key"
        label={t("accounts.key.label", { name: way?.name ?? "" })}
        hint={t("accounts.key.privacy")}
        error={form.refusal ?? undefined}
        secureTextEntry={!reveal}
        value={value}
        onChangeText={form.setValue}
        onSubmitEditing={form.submit}
        returnKeyType="done"
        placeholder={t("accounts.key.placeholder")}
        autoComplete="off"
        // Neither a password manager nor the keyboard's own dictionary keeps a key.
        textContentType="none"
        importantForAutofill="no"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <View className="flex-row flex-wrap gap-2">
        <Button size="sm" icon={reveal ? EyeOff : Eye} onPress={() => setReveal(!reveal)}>
          {reveal ? t("accounts.key.hide") : t("accounts.key.show")}
        </Button>
        {page ? (
          <Button size="sm" icon={ExternalLink} onPress={() => void openBrowserAsync(page)}>
            {t("accounts.key.getAt", { host: hostOf(page) })}
          </Button>
        ) : null}
      </View>
      <Button
        testID="service-key-submit"
        variant="primary"
        size="lg"
        disabled={!value.trim()}
        busy={form.busy}
        onPress={form.submit}
      >
        {form.submitLabel}
      </Button>
      {notHere.length > 0 ? (
        <Text size="footnote" tone="ink-2">
          {t("accounts.ways.notHere", { names: joinList(notHere, i18n.language) })}
        </Text>
      ) : null}
    </View>
  );
}
