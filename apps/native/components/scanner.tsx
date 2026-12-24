import { type Pairing, readPairingLink } from "@novogent/core/pairing-link";
import { useTranslation } from "@novogent/i18n";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { CameraView } from "expo-camera";
import { useRef } from "react";
import { View } from "react-native";

/** The camera over a pairing code; any other code in front of it is passed over. */
export function Scanner({
  open,
  onClose,
  onFound,
}: {
  open: boolean;
  onClose: () => void;
  onFound: (pairing: Pairing) => void;
}) {
  const { t } = useTranslation();
  // The camera reports one code many times before the sheet is gone.
  const found = useRef(false);
  return (
    <Sheet open={open} onClose={onClose} title={t("phone.pair.scan")}>
      <View className="gap-3 px-5 pb-2">
        <Text size="subhead" tone="ink-2">
          {t("phone.pair.where")}
        </Text>
        <View className="aspect-square w-full overflow-hidden rounded-3xl bg-fill-2">
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onCameraReady={() => {
              found.current = false;
            }}
            onBarcodeScanned={({ data }) => {
              const pairing = found.current ? null : readPairingLink(data);
              if (!pairing) return;
              found.current = true;
              onFound(pairing);
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}
