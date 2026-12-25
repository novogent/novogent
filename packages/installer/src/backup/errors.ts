import type { BackupProblem } from "./schemas";

/** A backup or a restore that did not happen, and why. */
export class BackupError extends Error {
  override name = "BackupError";
  constructor(
    readonly problem: BackupProblem | "wrongKey" | "notABackup" | "otherVersion" | "otherAccess",
    message: string,
  ) {
    super(message);
  }
}
