import type { PaletteNeed, PalettePath } from "./places.ts";

interface SettingEntry {
  to: PalettePath;
  /** The translation key of its name, the one its own page shows where that says enough. */
  label: string;
  /**
   * The ids of the elements that hold it, the first one its own. The others stand for it while it
   * is not drawn, such as the switch that turns backups on for their schedule.
   */
  marks: readonly [string, ...string[]];
  needs?: PaletteNeed;
  /** Only a wide window has it. */
  wide?: boolean;
}

const NOTES_OFF = ["notifications-device", "notifications-unavailable"] as const;

/** Single settings the search opens on their own row. */
const SETTINGS = {
  timeZone: {
    to: "/settings/profile",
    label: "settings.timeZone.title",
    marks: ["settings-time-zone"],
  },
  chatWidth: {
    to: "/settings/profile",
    label: "chat.width.title",
    marks: ["settings-chat-width"],
    wide: true,
  },
  steps: {
    to: "/settings/profile",
    label: "settings.chat.steps",
    marks: ["settings-steps-open"],
  },
  sideNotes: {
    to: "/settings/profile",
    label: "settings.chat.lookout",
    marks: ["settings-lookout"],
  },
  suggestNext: {
    to: "/settings/profile",
    label: "settings.chat.suggest",
    marks: ["settings-suggest-next"],
  },
  speechLanguage: {
    to: "/settings/profile",
    label: "voice.language.title",
    marks: ["settings-speech-language"],
  },
  writingStyle: {
    to: "/settings/profile",
    label: "readyJobs.style.title",
    marks: ["settings-writing"],
  },
  workspaceName: {
    to: "/settings/company",
    label: "palette.settingNames.workspaceName",
    marks: ["company-name"],
    needs: "owner",
  },
  workspaceColour: {
    to: "/settings/company",
    label: "settings.appearance.companyColour",
    marks: ["company-colour"],
    needs: "owner",
  },
  workspaceTimeZone: {
    to: "/settings/company",
    label: "palette.settingNames.workspaceTimeZone",
    marks: ["company-time-zone"],
    needs: "owner",
  },
  defaultModel: {
    to: "/settings/models",
    label: "accounts.defaultTitle",
    marks: ["default-model"],
    needs: "owner",
  },
  addService: {
    to: "/settings/models",
    label: "accounts.add",
    marks: ["add-service"],
    needs: "owner",
  },
  backupModels: {
    to: "/settings/models",
    label: "accounts.backups.title",
    marks: ["add-backup", "backup-0"],
    needs: "owner",
  },
  notifications: {
    to: "/settings/notifications",
    label: "palette.settingNames.notifications",
    marks: NOTES_OFF,
  },
  hideMessageText: {
    to: "/settings/notifications",
    label: "palette.settingNames.hideMessageText",
    marks: ["notifications-hide", ...NOTES_OFF],
  },
  quietHours: {
    to: "/settings/notifications",
    label: "notifications.settings.quiet",
    marks: ["notifications-quiet", ...NOTES_OFF],
  },
  botNotifications: {
    to: "/settings/notifications",
    label: "notifications.settings.botsTitle",
    marks: ["notifications-bots", ...NOTES_OFF],
  },
  calls: {
    to: "/settings/notifications",
    label: "notifications.settings.calls.toggle",
    marks: ["calls-on"],
  },
  passkeys: {
    to: "/settings/security",
    label: "security.passkeys.title",
    marks: ["add-passkey"],
  },
  password: {
    to: "/settings/security",
    label: "security.password.title",
    marks: ["password-open"],
  },
  twoStep: {
    to: "/settings/security",
    label: "palette.settingNames.twoStep",
    marks: ["authenticator"],
  },
  backupSchedule: {
    to: "/settings/backups",
    label: "palette.settingNames.backupSchedule",
    marks: ["backup-schedule", "backups-off"],
    needs: "owner",
  },
  backupsKept: {
    to: "/settings/backups",
    label: "palette.settingNames.backupsKept",
    marks: ["backup-keep", "backups-off"],
    needs: "owner",
  },
  backupFolder: {
    to: "/settings/backups",
    label: "palette.settingNames.backupFolder",
    marks: ["backup-folder", "backups-off"],
    needs: "owner",
  },
  restoreBackup: {
    to: "/settings/backups",
    label: "settings.backups.restore.sheet.title",
    marks: ["backup-restore", "backup-restore-no-service"],
    needs: "owner",
  },
  recall: {
    to: "/settings/memory",
    label: "memory.setup.recall",
    marks: ["memory-recall"],
    needs: "owner",
  },
  memoryModels: {
    to: "/settings/memory",
    label: "memory.models.title",
    marks: ["memory-models"],
    needs: "owner",
  },
  keepAwake: {
    to: "/settings/server",
    label: "settings.keepAwake.title",
    marks: ["keep-awake"],
    needs: "owner",
  },
  automaticUpdates: {
    to: "/settings/server",
    label: "settings.updates.automatic",
    marks: ["novogent-update-automatic", "novogent-update"],
    needs: "owner",
  },
  securityCheck: {
    to: "/settings/server",
    label: "settings.health.audit",
    marks: ["security-audit"],
    needs: "owner",
  },
  spendingLimit: {
    to: "/company/policy",
    label: "palette.settingNames.spendingLimit",
    marks: ["policy-spend"],
  },
  decidesAlone: {
    to: "/company/policy",
    label: "company.autonomy.title",
    marks: ["policy-autonomy"],
  },
  goesToPerson: {
    to: "/company/policy",
    label: "company.policy.closed.title",
    marks: ["policy-closed"],
  },
  planShare: {
    to: "/company/policy",
    label: "palette.settingNames.planShare",
    marks: ["policy-reserve"],
  },
  plansOnly: {
    to: "/company/policy",
    label: "company.policy.plansOnly.title",
    marks: ["plans-only"],
  },
  speakingUp: {
    to: "/company/policy",
    label: "company.policy.advice.title",
    marks: ["policy-advice"],
  },
  neverRules: {
    to: "/company/policy",
    label: "company.policy.never.title",
    marks: ["never"],
  },
  heldSends: {
    to: "/company/policy",
    label: "company.policy.sends.title",
    marks: ["hold-sends"],
  },
  checkedSends: {
    to: "/company/policy",
    label: "company.policy.checkSends.title",
    marks: ["check-sends"],
  },
  fileSnapshots: {
    to: "/company/policy",
    label: "company.policy.snapshots.title",
    marks: ["file-snapshots"],
  },
  workPlace: {
    to: "/company/policy",
    label: "company.policy.ownComputer.heading",
    marks: ["own-computer"],
  },
  startsLimit: {
    to: "/company/budget",
    label: "palette.settingNames.startsLimit",
    marks: ["starts-limit"],
    needs: "owner",
  },
} as const satisfies Record<string, SettingEntry>;

export type PaletteSetting = keyof typeof SETTINGS;

/** One setting the search opens, with the page it is on and its element there. */
export interface PaletteSettingPlace extends SettingEntry {
  setting: PaletteSetting;
}

export const PALETTE_SETTINGS: readonly PaletteSettingPlace[] = (
  Object.keys(SETTINGS) as PaletteSetting[]
).map((setting) => ({ setting, ...SETTINGS[setting] }));

export const paletteSetting = (setting: PaletteSetting): PaletteSettingPlace => ({
  setting,
  ...SETTINGS[setting],
});

/** The setting an address with its element's id as the fragment points at, if it is one of these. */
export function settingAt(path: string, fragment: string): PaletteSettingPlace | null {
  return PALETTE_SETTINGS.find((each) => each.to === path && each.marks[0] === fragment) ?? null;
}
