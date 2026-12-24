import { refusalKey, useFormat, usePasskeyList, useRefreshAuth } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import * as WebBrowser from "expo-web-browser";
import { KeyRound, Plus } from "lucide-react-native";
import { useEffect } from "react";
import { AppState, View } from "react-native";

import { useSession } from "@/lib/session";

import { useAuthCalls } from "./queries";

/**
 * The account's passkeys. One is added on the workspace's own page in the phone's browser, since a
 * passkey belongs to that address; one is removed here while another way in remains.
 */
export function PasskeysSection() {
  const { t } = useTranslation();
  const format = useFormat();
  const { workspace } = useSession();
  const { passkeys, keys, remove, lastWayIn } = usePasskeyList(useAuthCalls());
  const refresh = useRefreshAuth();
  // On Android the browser is another app, so coming back is what tells that it was closed.
  useEffect(() => {
    const seen = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => seen.remove();
  }, [refresh]);

  if (passkeys.isPending) return <ListSkeleton rows={2} />;
  if (passkeys.isError)
    return <LoadError message={t("security.loadFailed")} onRetry={() => void passkeys.refetch()} />;

  const failure = refusalKey(remove.error);
  return (
    <View className="gap-2">
      <ListGroup
        title={t("security.passkeys.title")}
        footer={lastWayIn ? t("security.passkeys.lastWayIn") : t("security.passkeys.footer")}
      >
        {keys.length === 0 ? <Row title={t("security.passkeys.empty")} /> : null}
        {keys.map((key) => {
          const name = key.name || t("security.passkeys.unnamed");
          return (
            <Row
              key={key.id}
              leading={<Tile icon={KeyRound} />}
              title={name}
              subtitle={
                key.createdAt
                  ? t("security.passkeys.added", { date: format.day(new Date(key.createdAt)) })
                  : undefined
              }
              trailing={
                <Button
                  size="sm"
                  accessibilityLabel={`${t("security.passkeys.remove")} ${name}`}
                  disabled={lastWayIn || remove.isPending}
                  onPress={() => remove.mutate(key.id)}
                >
                  {t("security.passkeys.remove")}
                </Button>
              }
            />
          );
        })}
        <Row
          testID="add-passkey"
          leading={<Tile icon={Plus} />}
          title={t("security.passkeys.add")}
          subtitle={t("phone.settings.passkeyInBrowser")}
          opens
          onPress={() =>
            void WebBrowser.openBrowserAsync(`${workspace.origin}/settings/security`)
              .catch(() => undefined)
              .then(refresh)
          }
        />
      </ListGroup>
      {failure ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {t(failure)}
        </Text>
      ) : null}
    </View>
  );
}
