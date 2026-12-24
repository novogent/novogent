import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Eye, EyeOff } from "lucide-react-native";
import { type ComponentProps, useState } from "react";
import { View } from "react-native";

type FieldProps = Omit<
  ComponentProps<typeof Field>,
  "testID" | "error" | "value" | "onChange" | "onChangeText"
> & {
  /** The name forms and their checks find the field by. */
  id: string;
  error?: string | null;
  value: string;
  onChange: (value: string) => void;
};

/** A labelled field for an address, a name or an id, which the keyboard leaves as it was typed. */
export function TextField({ id, error, onChange, ...input }: FieldProps) {
  return (
    <Field
      testID={id}
      error={error ?? undefined}
      onChangeText={onChange}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      {...input}
    />
  );
}

/**
 * A field for a password, key or card code: masked unless the person shows it, never offered to or
 * filled from a password manager, and never in the keyboard's own dictionary.
 */
export function SecretField(props: FieldProps) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <View className="gap-2">
      <TextField
        {...props}
        secureTextEntry={!shown}
        autoComplete="off"
        textContentType="none"
        importantForAutofill="no"
      />
      <View className="flex-row">
        <Button
          testID={`${props.id}-reveal`}
          size="sm"
          icon={shown ? EyeOff : Eye}
          accessibilityLabel={`${shown ? t("connections.field.hide") : t("connections.field.show")}, ${props.label}`}
          onPress={() => setShown(!shown)}
        >
          {shown ? t("connections.field.hide") : t("connections.field.show")}
        </Button>
      </View>
    </View>
  );
}
