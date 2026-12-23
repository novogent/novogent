import {
  GROUP_MAX_FILE_BYTES,
  GROUP_MAX_FILES,
  GROUP_MAX_FILES_BYTES,
} from "@novogent/api/schemas/group-limits";

import { checkAttachments, type AttachmentProblem } from "../chat/attachments.ts";

/** `tooMuch`: it fits alone, but not beside the message's other files. */
export type GroupFileProblem = AttachmentProblem | "tooMuch";

/** Which of the picked files a group's message can carry beside the ones it `holds`. */
export function checkGroupFiles<T extends { name: string; size: number }>(
  files: T[],
  holds: readonly { size: number }[],
): { accepted: T[]; refused: { file: T; problem: GroupFileProblem }[] } {
  const checked = checkAttachments(files, holds.length, {
    files: GROUP_MAX_FILES,
    bytes: GROUP_MAX_FILE_BYTES,
  });
  const refused: { file: T; problem: GroupFileProblem }[] = [...checked.refused];
  let bytes = holds.reduce((sum, file) => sum + file.size, 0);
  const accepted = checked.accepted.filter((file) => {
    if (bytes + file.size > GROUP_MAX_FILES_BYTES) {
      refused.push({ file, problem: "tooMuch" });
      return false;
    }
    bytes += file.size;
    return true;
  });
  return { accepted, refused };
}
