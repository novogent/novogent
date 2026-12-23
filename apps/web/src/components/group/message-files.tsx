import type { GroupFile } from "@novogent/api/schemas/groups";
import { fileSize, type PendingGroupFile } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FileText } from "lucide-react";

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
  const { i18n } = useTranslation();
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
            <span className="flex h-16 w-52 max-w-full items-center gap-2 rounded-xl bg-fill-1 px-3">
              <FileText aria-hidden className="size-5 shrink-0 text-accent" />
              <span className="min-w-0">
                <span className="block truncate text-footnote font-medium">{file.name}</span>
                <span className="block text-caption text-ink-2">
                  {fileSize(file.size, i18n.language)}
                </span>
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
