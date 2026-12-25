/** A section of Settings: a row of its list and the page it opens. */
export interface SettingsPlace {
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
    | "deleted"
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
    | "/settings/deleted"
    | "/settings/about";
  /** Other pages that sit under the section: they light its row, and their Back goes to it. */
  under?: readonly string[];
  /** Only an owner of the installation has the section. */
  owner?: boolean;
}

/** In the order the sections are listed; a page under none of them is Settings itself. */
export const SETTINGS_PLACES: readonly SettingsPlace[] = [
  { id: "setup", to: "/settings/setup" },
  { id: "account", to: "/settings/profile", under: ["/settings/writing", "/settings/mail"] },
  { id: "company", to: "/settings/company", under: ["/settings/transfer"] },
  { id: "models", to: "/settings/models", under: ["/settings/local-models"] },
  { id: "notifications", to: "/settings/notifications" },
  { id: "security", to: "/settings/security" },
  { id: "remoteAccess", to: "/settings/remote-access", owner: true },
  { id: "backups", to: "/settings/backups", owner: true },
  { id: "memory", to: "/settings/memory" },
  { id: "server", to: "/settings/server", under: ["/settings/logs"] },
  { id: "deleted", to: "/settings/deleted" },
  { id: "about", to: "/settings/about", under: ["/settings/changes"] },
];

const within = (path: string, page: string) => path === page || path.startsWith(`${page}/`);

/** The section a Settings path belongs to, its own page or one under it; null for Settings itself. */
export function settingsPlaceAt(path: string): SettingsPlace | null {
  return (
    SETTINGS_PLACES.find(
      (place) => within(path, place.to) || (place.under ?? []).some((page) => within(path, page)),
    ) ?? null
  );
}

/** Where Back goes from a Settings page: to its section from a page under one, else to Settings. */
export function settingsBack(path: string): SettingsPlace["to"] | "/settings" {
  const place = settingsPlaceAt(path);
  return place && path !== place.to ? place.to : "/settings";
}
