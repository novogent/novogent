import { prettyModel } from "@novogent/core";
import { useModelServer } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useModelHome } from "./model-home";

/**
 * A model server on the company's network or online (Ollama, LM Studio, any OpenAI-compatible
 * API): the address, a key when it needs one, then the model to start with. Hermes does the
 * looking, from its side of the network.
 */
export function ServerPanel({ onConnected }: { onConnected: (name: string) => void }) {
  const { t } = useTranslation();
  const { home } = useModelHome();
  const form = useModelServer(home, onConnected);
  const { found } = form;

  return (
    <View className="gap-4">
      <Field
        testID="server-address"
        label={t("accounts.server.address")}
        hint={t("accounts.server.addressHint")}
        error={form.addressProblem ?? undefined}
        value={form.address}
        onChangeText={form.setAddress}
        onSubmitEditing={form.submit}
        returnKeyType="go"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <Field
        testID="server-key"
        label={t("accounts.server.key")}
        error={form.keyProblem ?? undefined}
        secureTextEntry
        value={form.apiKey}
        onChangeText={form.setApiKey}
        onSubmitEditing={form.submit}
        returnKeyType="go"
        autoComplete="off"
        // Neither a password manager nor the keyboard's own dictionary keeps a key.
        textContentType="none"
        importantForAutofill="no"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      {found ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("accounts.server.pick")}>
          <ListGroup
            title={t("accounts.server.pick")}
            footer={found.private ? t("accounts.server.privateLine") : undefined}
          >
            {found.models.map((id) => (
              <Row
                key={id}
                title={prettyModel(id)}
                chosen={form.model === id}
                onPress={() => form.setModel(id)}
              />
            ))}
          </ListGroup>
        </View>
      ) : null}
      {form.saveProblem ? (
        <Text
          size="footnote"
          tone="danger"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {form.saveProblem}
        </Text>
      ) : null}
      <Button
        testID="server-submit"
        variant="primary"
        size="lg"
        disabled={!form.canSubmit}
        busy={form.busy}
        onPress={form.submit}
      >
        {form.action}
      </Button>
    </View>
  );
}
