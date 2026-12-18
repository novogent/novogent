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
  UserRound,
  type LucideIcon,
} from "lucide-react";

/** A section of Settings: a row of the wide frame's nav and the page it opens. */
export interface SettingsSection {
  id:
    | "setup"
    | "account"
    | "company"
    | "models"
    | "notifications"
    | "security"
    | "remoteAccess"
    | "backups"
    | "memory"
    | "server"
    | "about";
  to:
    | "/settings/setup"
    | "/settings/profile"
    | "/settings/company"
    | "/settings/models"
    | "/settings/notifications"
    | "/settings/security"
    | "/settings/remote-access"
    | "/settings/backups"
    | "/settings/memory"
    | "/settings/server"
    | "/settings/about";
  icon: LucideIcon;
  /** Other pages that sit under the section: they light its row, and their Back goes to it. */
  under?: readonly string[];
  /** Only an owner of the installation has the section. */
  owner?: boolean;
}

/** In the nav's order; a page under none of them is Settings itself. */
export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  { id: "setup", to: "/settings/setup", icon: ListChecks },
  { id: "account", to: "/settings/profile", icon: UserRound },
  { id: "company", to: "/settings/company", icon: Building2, under: ["/settings/transfer"] },
  { id: "models", to: "/settings/models", icon: Sparkles, under: ["/settings/local-models"] },
  { id: "notifications", to: "/settings/notifications", icon: Bell },
  { id: "security", to: "/settings/security", icon: ShieldCheck },
  { id: "remoteAccess", to: "/settings/remote-access", icon: Globe, owner: true },
  { id: "backups", to: "/settings/backups", icon: Archive, owner: true },
  { id: "memory", to: "/settings/memory", icon: Lightbulb },
  { id: "server", to: "/settings/server", icon: Server, under: ["/settings/logs"] },
  { id: "about", to: "/settings/about", icon: Info, under: ["/settings/changes"] },
];

const within = (path: string, page: string) => path === page || path.startsWith(`${page}/`);

/** The section a Settings path belongs to, its own page or one under it; null for Settings itself. */
export function settingsSectionAt(path: string): SettingsSection | null {
  return (
    SETTINGS_SECTIONS.find(
      (section) =>
        within(path, section.to) || (section.under ?? []).some((page) => within(path, page)),
    ) ?? null
  );
}
