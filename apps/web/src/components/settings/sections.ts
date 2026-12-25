import { SETTINGS_PLACES, settingsPlaceAt, type SettingsPlace } from "@novogent/core";
import {
  Archive,
  Bell,
  Building2,
  Globe,
  Info,
  Lightbulb,
  ListChecks,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";

/** A section of Settings: a row of the wide frame's nav and the page it opens. */
export interface SettingsSection extends SettingsPlace {
  icon: LucideIcon;
}

const ICONS: Record<SettingsPlace["id"], LucideIcon> = {
  setup: ListChecks,
  account: UserRound,
  company: Building2,
  models: Sparkles,
  notifications: Bell,
  security: ShieldCheck,
  remoteAccess: Globe,
  backups: Archive,
  memory: Lightbulb,
  server: Server,
  deleted: Trash2,
  about: Info,
};

export const SETTINGS_SECTIONS: readonly SettingsSection[] = SETTINGS_PLACES.map((place) => ({
  ...place,
  icon: ICONS[place.id],
}));

export { settingsPlaceAt as settingsSectionAt };
