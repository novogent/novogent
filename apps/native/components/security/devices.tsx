import { type SignedInDevice, useDeviceLabel, useDeviceList } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { LogOut, Monitor, Smartphone } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useRosterWords } from "@/components/roster/words";

import { useAuthCalls } from "./queries";

/** The signed-in devices, this phone first, each but this one closable. */
export function DevicesSection({
  devices,
  current,
}: {
  devices: readonly SignedInDevice[];
  current: string | null;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const labelOf = useDeviceLabel();
  const { sorted, signOut, signOutOthers, failure } = useDeviceList(
    useAuthCalls(),
    devices,
    current,
  );
  const [now] = useState(() => Date.now());

  return (
    <View className="gap-2">
      <ListGroup title={t("security.devices.title")} footer={t("security.devices.footer")}>
        {sorted.map((device) => {
          const { label, phone } = labelOf(device.userAgent);
          const here = device.token === current;
          return (
            <Row
              key={device.token}
              leading={<Tile icon={phone ? Smartphone : Monitor} />}
              title={label}
              subtitle={
                here
                  ? t("security.devices.thisDevice")
                  : t("security.devices.lastActive", {
                      time: words.time(new Date(device.updatedAt).getTime(), now),
                    })
              }
              trailing={
                here ? undefined : (
                  <Button
                    size="sm"
                    accessibilityLabel={`${t("security.devices.signOut")} ${label}`}
                    disabled={signOut.isPending}
                    onPress={() => signOut.mutate(device.token)}
                  >
                    {t("security.devices.signOut")}
                  </Button>
                )
              }
            />
          );
        })}
        {sorted.length > 1 ? (
          <Row
            testID="sign-out-others"
            leading={<Tile icon={LogOut} />}
            title={t("security.devices.signOutOthers")}
            disabled={signOutOthers.isPending}
            onPress={() => signOutOthers.mutate()}
          />
        ) : null}
      </ListGroup>
      {failure ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {t(failure)}
        </Text>
      ) : null}
    </View>
  );
}
