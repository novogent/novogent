import { filePageAddress, nameOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Check, Link2, Share, SquareArrowOutUpRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useCopy } from "@/components/chat/use-copy";
import { useSession } from "@/lib/session";

import { saveFolderFile, useDownload, useOpenElsewhere } from "./shared";

/** A file as the folder listed it. */
export interface ListedFile {
  path: string;
  size: number | null;
  at: number | null;
}

/** Hands the file to the phone's share sheet, where it is saved or sent. */
export function DownloadButton({ path, primary }: { path: string; primary?: boolean }) {
  const { t } = useTranslation();
  const download = useDownload();
  return (
    <Button
      testID="share"
      icon={Share}
      variant={primary ? "primary" : "secondary"}
      busy={download.isPending}
      onPress={() => download.mutate(path)}
    >
      {t("phone.files.share")}
    </Button>
  );
}

/** Opens the file in the phone's own viewer or another app. */
export function OpenButtons({ file }: { file: ListedFile }) {
  const { t } = useTranslation();
  const session = useSession();
  const open = useOpenElsewhere();
  return (
    <Button
      testID="open-elsewhere"
      icon={SquareArrowOutUpRight}
      busy={open.isPending}
      onPress={() =>
        open.mutate({ name: nameOf(file.path), save: saveFolderFile(session, file.path) })
      }
    >
      {t("phone.files.openElsewhere")}
    </Button>
  );
}

/** Copies the address of the file's page, for a teammate signed in to the same company. */
export function CopyLinkButton({ path }: { path: string }) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const { copied, copy } = useCopy();
  return (
    <Button
      testID="copy-link"
      icon={copied ? Check : Link2}
      onPress={() => void copy(filePageAddress(workspace.origin, path))}
    >
      {copied ? t("files.open.copied") : t("files.open.copyLink")}
    </Button>
  );
}

/** A file's way out of this page: the share sheet, another app and its link. */
export function FileActions({
  file,
  children,
}: {
  file: ListedFile;
  /** Actions of the page itself (edit, history), shown before the ways out. */
  children?: ReactNode;
}) {
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      {children}
      <DownloadButton path={file.path} />
      <OpenButtons file={file} />
      <CopyLinkButton path={file.path} />
    </View>
  );
}
