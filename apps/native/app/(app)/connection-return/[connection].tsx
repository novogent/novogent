import { connectionName, SIGN_IN_OUTCOME_KEYS } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { EmptyState } from "@novogent/ui-native/components/states";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { ConnectionMark } from "@/components/connections/connection-mark";
import { outcomeOf } from "@/components/connections/sign-in-window";
import { back } from "@/lib/go";

/** How a connection's sign-in ended when it did not work. The answer itself never comes this way. */
export default function ConnectionReturnRoute() {
  const { connection } = useLocalSearchParams<{ connection: string }>();
  const { t } = useTranslation();
  return (
    <View testID="connection-return" className="flex-1 justify-center bg-bg px-5">
      <EmptyState
        art={<ConnectionMark name={connection} size={64} />}
        title={t(SIGN_IN_OUTCOME_KEYS[outcomeOf(connection)], {
          service: connectionName(connection),
        })}
        action={<Button onPress={() => back()}>{t("connections.return.goBack")}</Button>}
      />
    </View>
  );
}
