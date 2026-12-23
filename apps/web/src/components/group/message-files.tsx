import type { GroupFile } from "@novogent/api/schemas/groups";
import type { PendingGroupFile } from "@novogent/core";

import { FileCard } from "@/components/files/file-card";
import { SentFileView } from "@/components/files/sent-file";
import { client } from "@/utils/orpc";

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
  return (
    <ul className="flex flex-wrap justify-end gap-2">
      {files.map((file) => (
        <li key={file.id}>
          <SentFileView
            file={{
              name: file.name,
              size: file.size,
              picture: file.kind === "image",
              key: ["group-file", groupId, file.id],
              read: async (signal) => {
                const got = await client.groups.file(
                  { groupId, messageId, fileId: file.id },
                  { signal },
                );
                return new Blob([await got.arrayBuffer()], { type: got.type });
              },
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** The files of a message still on its way, from this device. */
export function PendingFiles({ files }: { files: readonly PendingGroupFile[] }) {
  return (
    <ul className="flex flex-wrap justify-end gap-2">
      {files.map((file, index) => (
        <li key={`${index}-${file.name}`}>
          {file.preview ? (
            <img
              src={file.preview}
              alt={file.name}
              className="size-28 rounded-xl object-cover min-[640px]:size-36"
            />
          ) : (
            <FileCard file={file} />
          )}
        </li>
      ))}
    </ul>
  );
}
