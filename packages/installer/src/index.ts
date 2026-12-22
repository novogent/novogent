/**
 * Novogent's installer: finds or installs Hermes, settles the Node the server runs on, installs the
 * `novogent` package as a user service and sets up how people reach it, then runs, updates and
 * removes that installation. Every flow talks to the person only through a `Ui`, which the
 * `novogent` command implements in a terminal and the desktop app on its installer page.
 */
export type { AccessFlags, AccessKind } from "./access";
export { isAccessKind } from "./access";
export {
  adoptWorkspaces,
  readWorkspaces,
  provisionWorkspace,
  workspaceLayout,
  workspaceOrigin,
  workspaceSettings,
  type WorkspaceSource,
  type WorkspaceEntry,
} from "./workspaces";
export { serviceHome } from "./layout";
export { pairCompanion } from "./companion";
export { maintainCompanion } from "./companion-maintenance";
export { compareVersions } from "./detect/system";
export { setupLink, waitForServer, waitsForOwner } from "./finish";
export { sharedCompanions } from "./impact";
export {
  DEFAULT_PORT,
  defaultHome,
  hookPortFor,
  defaultWorkspace,
  layoutOf,
  packageParts,
  type Layout,
} from "./layout";
export { abandonServer, announceServer } from "./listening";
export {
  backupNow,
  connect,
  control,
  doctor,
  logs,
  quickTunnel,
  restore,
  rollback,
  status,
  uninstall,
} from "./manage";
export { restoreAsked } from "./backup";
export { onboard, type OnboardFlags, type OnboardResult } from "./onboard";
export { repair, type RepairResult } from "./repair";
export { relayLines } from "./run";
export { checkUpdate, pendingUpdate, update } from "./update";
export { planOf, trustedOrigins } from "./server-env";
export {
  ensureOwnerCode,
  ensureSecret,
  readEnvFile,
  readOwnerCode,
  readInstallation,
  readState,
  securePrivate,
  type InstallState,
} from "./state";
export { readPackage } from "./steps/app";
export { installPlugin } from "./steps/hermes";
export type { Part } from "./steps/service";
export {
  chooseLanguage,
  createTranslate,
  type Front,
  isLanguage,
  type InstallerKey,
  type Translate,
} from "./strings";
export {
  Cancelled,
  NeedsAnswer,
  Stop,
  type AttachOptions,
  type Choice,
  type TextOptions,
  type Ui,
} from "./ui";
