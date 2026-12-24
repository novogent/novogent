import { MARK_PICTURE, type PictureSize } from "@novogent/api/schemas/picture";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Menu } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import {
  type ImagePickerOptions,
  type ImagePickerResult,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  UIImagePickerPreferredAssetRepresentationMode,
} from "expo-image-picker";
import { Camera, Folder, Images } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { PictureEasel, type PictureJob } from "./picture-easel";

/**
 * A round picture with a button to choose another from the phone's photos, its camera or its files,
 * and one to take it away. A photo is cut to a square first where it fills the round. The file
 * becomes the small picture the server takes, at `size`, before `onPick` gets it.
 */
export function PictureChoice({
  label,
  mark,
  chosen,
  fit,
  size = MARK_PICTURE,
  saving,
  failed,
  note,
  action,
  onPick,
}: {
  label: string;
  /** The picture as it shows, or what shows without one, 64 px round. */
  mark: ReactNode;
  chosen: boolean;
  fit: "cover" | "contain";
  /** How large a picture to make: a person's or a company's unless given. */
  size?: PictureSize;
  saving: boolean;
  /** Words for a save that failed; null after the next pick. */
  failed: string | null;
  note: string;
  /** A stable hook for the smoke spec. */
  action: string;
  onPick: (picture: string | null) => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [job, setJob] = useState<PictureJob | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const make = async (take: () => Promise<string | null>) => {
    setProblem(null);
    try {
      const source = await take();
      if (source) setJob({ source, fit, size });
    } catch {
      setProblem(t("settings.picture.unreadable"));
    }
  };
  const options: ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: fit === "cover",
    aspect: [1, 1],
    quality: 0.8,
    preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const read = (uri: string, type: string | undefined) => {
    const file = new File(uri);
    return file.base64().then((data) => {
      // The picker left its own copy in the cache.
      file.delete();
      return `data:${type ?? "image/jpeg"};base64,${data}`;
    });
  };
  const photo = async (result: Promise<ImagePickerResult>) => {
    const asset = (await result).assets?.[0];
    return asset ? read(asset.uri, asset.mimeType) : null;
  };
  const error = problem ?? failed;
  return (
    <>
      <ListGroup title={label}>
        <View className="flex-row items-center gap-4 p-3">
          {mark}
          <View className="flex-1 flex-row flex-wrap gap-2">
            <Button
              testID={`${action}-choose`}
              busy={job !== null || saving}
              onPress={() => setAsking(true)}
            >
              {chosen ? t("settings.picture.change") : t("settings.picture.choose")}
            </Button>
            {chosen ? (
              <Button
                testID={`${action}-remove`}
                variant="quiet"
                disabled={job !== null || saving}
                onPress={() => {
                  setProblem(null);
                  onPick(null);
                }}
              >
                {t("settings.picture.remove")}
              </Button>
            ) : null}
          </View>
        </View>
      </ListGroup>
      <Text
        size="footnote"
        tone={error ? "danger" : "ink-2"}
        accessibilityRole={error ? "alert" : undefined}
        accessibilityLiveRegion={error ? "polite" : undefined}
        className="-mt-2.5 px-1"
      >
        {error ?? note}
      </Text>
      <Menu
        open={asking}
        onClose={() => setAsking(false)}
        title={t("phone.files.from")}
        actions={[
          {
            label: t("phone.files.library"),
            icon: Images,
            onPress: () => void make(() => photo(launchImageLibraryAsync(options))),
          },
          {
            label: t("phone.files.camera"),
            icon: Camera,
            onPress: () =>
              void requestCameraPermissionsAsync().then(({ granted }) =>
                granted
                  ? make(() => photo(launchCameraAsync(options)))
                  : setProblem(t("phone.files.noCamera")),
              ),
          },
          {
            label: t("phone.files.documents"),
            icon: Folder,
            onPress: () =>
              void make(async () => {
                const { assets } = await getDocumentAsync({ type: "image/*" });
                const file = assets?.[0];
                return file ? read(file.uri, file.mimeType) : null;
              }),
          },
        ]}
      />
      {job ? (
        <PictureEasel
          job={job}
          onDone={(picture) => {
            setJob(null);
            if (picture === null) setProblem(t("settings.picture.unreadable"));
            else onPick(picture);
          }}
        />
      ) : null}
    </>
  );
}
