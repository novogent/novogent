import { usePairPhone } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { Smartphone } from "lucide-react-native";
import { View } from "react-native";

import { CodeFrame } from "@/components/messaging/qr-code";

import { useAuthCalls } from "./queries";

const SIZE = 232;

/** Signs another phone of the person in: a code on this screen, which that phone scans. */
export function PairPhoneSection({ devices }: { devices: readonly { token: string }[] }) {
  const { t } = useTranslation();
  const { make, making, done, expired, link, problem } = usePairPhone(useAuthCalls(), devices);

  return (
    <View className="gap-2">
      <ListGroup title={t("security.pairing.title")}>
        <Row
          leading={<Tile icon={Smartphone} />}
          title={done ? t("security.pairing.done") : t("phone.settings.pairAnother")}
          trailing={
            link ? undefined : (
              <Button testID="pair-phone" size="sm" busy={making} onPress={make}>
                {t("security.pairing.show")}
              </Button>
            )
          }
        />
        {link ? (
          <View className="items-center gap-3 px-4 pt-2 pb-4">
            <CodeFrame qr={link} size={SIZE} expired={expired} face={null} onNewCode={make} />
            <Text size="footnote" tone="ink-2" className="w-full max-w-sm text-center">
              {t("security.pairing.scan")}
            </Text>
          </View>
        ) : null}
      </ListGroup>
      {problem ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {t(`security.pairing.${problem}`)}
        </Text>
      ) : null}
    </View>
  );
}
