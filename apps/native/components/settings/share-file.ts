import { File } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { Platform } from "react-native";

import { saveAnswerFile } from "@/lib/answer-file";
import { type Session, useSession } from "@/lib/session";
import { givenFile, removeTemporary } from "@/lib/temporary-files";

/**
 * Brings a file to this phone and hands it to the share sheet, where the person keeps it. It goes
 * once the sheet closed; Android's sheet closes before the chosen app has read it, so there it goes
 * with the next one, at the next start or when the sign-in ends.
 */
export async function shareFile(
  name: string,
  write: (file: File) => Promise<unknown>,
): Promise<void> {
  const file = await givenFile(name, write);
  try {
    await shareAsync(file.uri, { dialogTitle: name });
  } finally {
    if (Platform.OS === "ios") removeTemporary(file.uri);
  }
}

/** Shares a file the API answers inside an object, which the typed client cannot take here. */
export function useShareAnswer() {
  const session = useSession();
  return (name: string, call: Parameters<typeof saveAnswerFile>[1]) =>
    shareFile(name, (file) => saveAnswerFile(session, call, file));
}

/** Shares a backup the server keeps. It can be gigabytes, so it goes straight to storage. */
export async function shareBackup(session: Session, name: string): Promise<void> {
  const address = session.url(`/api/backups/${encodeURIComponent(name)}`);
  await shareFile(name, (file) =>
    File.downloadFileAsync(address, file, { headers: session.headers(), idempotent: true }),
  );
}
