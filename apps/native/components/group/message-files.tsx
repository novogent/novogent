import type { GroupFile } from "@novogent/api/schemas/groups";
import type { PendingGroupFile } from "@novogent/core";
import { Image, View } from "react-native";

import { FileCard } from "@/components/files/file-card";
import { SentFileView } from "@/components/files/sent-file";
import { useSession } from "@/lib/session";

/** The files a person sent with a message of the group, over its words as in a Bot's chat. */
export function MessageFiles({
  groupId,
  messageId,
  files,
}: {
  groupId: string;
  messageId: string;
  files: readonly GroupFile[];
}) {
  const { client } = useSession();
  return (
    <View className="flex-row flex-wrap justify-end gap-2">
      {files.map((file) => (
        <SentFileView
          key={file.id}
          file={{
            name: file.name,
            size: file.size,
            picture: file.kind === "image",
            key: ["group-file", groupId, file.id],
            read: (signal) =>
              client.groups.file({ groupId, messageId, fileId: file.id }, signal ? { signal } : {}),
          }}
        />
      ))}
    </View>
  );
}

/** The files of a message still on its way, from this device. */
export function PendingFiles({ files }: { files: readonly PendingGroupFile[] }) {
  return (
    <View className="flex-row flex-wrap justify-end gap-2">
      {files.map((file, index) =>
        file.preview ? (
          <Image
            key={`${index}-${file.name}`}
            source={{ uri: file.preview }}
            accessibilityLabel={file.name}
            className="size-28 rounded-xl"
          />
        ) : (
          <FileCard key={`${index}-${file.name}`} file={file} />
        ),
      )}
    </View>
  );
}
