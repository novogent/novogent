import { memberOf } from "../company/goals.ts";
import {
  APP_NAME_MAX,
  APP_NAME_MIN,
  APP_NAME_PATTERN,
  APP_PATH,
  APP_PATH_MAX,
} from "@novogent/api/schemas/app-path";
import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { GROUP_ID_PATTERN } from "@novogent/api/schemas/group-id";

/**
 * The app's pages a Bot may send a person to by their path, besides each Bot's own and each group
 * chat. Every path the plugin's guide lists must be one of them (`pages.test.ts`).
 */
const PAGES = {
  "/": "home",
  "/waiting": "waiting",
  "/bots": "bots",
  "/bots/new": "bots-new",
  "/bots/from-link": "bots-from-link",
  "/settings": "settings",
  "/settings/setup": "settings-setup",
  "/settings/company": "settings-company",
  "/settings/notifications": "settings-notifications",
  "/settings/remote-access": "settings-remote-access",
  "/settings/backups": "settings-backups",
  "/settings/logs": "settings-logs",
  "/settings/profile": "settings-profile",
  "/settings/writing": "settings-writing",
  "/settings/mail": "settings-mail",
  "/settings/models": "settings-models",
  "/settings/local-models": "settings-local-models",
  "/settings/memory": "settings-memory",
  "/settings/notifications/bots": "settings-notifications-bots",
  "/settings/security": "settings-security",
  "/settings/server": "settings-server",
  "/settings/transfer": "settings-transfer",
  "/settings/about": "settings-about",
  "/settings/changes": "settings-changes",
  "/settings/deleted": "settings-deleted",
  "/company": "company",
  "/company/budget": "company-budget",
  "/company/usage": "company-usage",
  "/company/activity": "company-activity",
  "/company/policy": "company-policy",
  "/company/rules": "company-rules",
  "/company/goals": "company-goals",
  "/company/organization": "company-organization",
  "/company/decisions": "company-decisions",
  "/company/reports": "company-reports",
  "/company/memory": "company-memory",
  "/company/data": "company-data",
  "/company/views": "company-views",
  "/company/apps": "company-apps",
  "/company/plan": "company-plan",
  "/company/templates": "company-templates",
  "/board": "board",
  "/files": "files",
  "/files/handed-over": "files-handed-over",
  "/routines": "routines",
  "/routines?view=ready": "routines-ready",
  "/people": "people",
  "/bring-over": "bring-over",
  "/colleagues": "colleagues",
  "/groups/new": "groups-new",
} as const;

/** The pages of one thing, by the pattern of their path; a part is whatever the page itself checks. */
const THING_PAGES = [
  [/^\/board\/[^/?#\s]+$/, "board-card"],
  [/^\/files\/view\?path=[^&#\s]+$/, "file"],
  [/^\/files\/handed\/[^/?#\s]+$/, "file-handed"],
  [/^\/company\/decisions\/[^/?#\s]+$/, "company-decision"],
  [/^\/company\/reports\/[^/?#\s]+$/, "company-report"],
  [/^\/company\/reports\/scorecard\/\d{4}-\d{2}-\d{2}$/, "company-scorecard"],
  [/^\/settings\/notifications\/devices\/[^/?#\s]+$/, "settings-notifications-device"],
] as const;

const BOT_PAGES = {
  "": "bot",
  about: "bot-about",
  abilities: "bot-abilities",
  actions: "bot-actions",
  computer: "bot-computer",
  connections: "bot-connections",
  conversations: "bot-conversations",
  following: "bot-following",
  mail: "bot-mail",
  meetings: "bot-meetings",
  memory: "bot-memory",
  messaging: "bot-messaging",
  passwords: "bot-passwords",
  routines: "bot-routines",
  rules: "bot-rules",
  settings: "bot-settings",
} as const;

/** The pages of one thing of a Bot, by the page that lists them. */
const BOT_THING_PAGES = {
  conversations: "bot-conversation",
  meetings: "bot-meeting",
  routines: "bot-routine",
} as const;

export type AppPageKind =
  | (typeof PAGES)[keyof typeof PAGES]
  | (typeof THING_PAGES)[number][1]
  | (typeof BOT_PAGES)[keyof typeof BOT_PAGES]
  | "company-memory-team"
  | (typeof BOT_THING_PAGES)[keyof typeof BOT_THING_PAGES]
  | "app"
  | "group";

/** A page of the app a reply links to: its path, which page it is, and the Bot it belongs to. */
export interface AppPage {
  path: string;
  kind: AppPageKind;
  botId: string | null;
}

/** The app page `href` names (`/settings/models`, `/bots/<id>/memory`), or null for any other address. */
export function appPage(href: string): AppPage | null {
  const path = href.trim().replace(/(?<=.)\/$/, "");
  if (Object.hasOwn(PAGES, path))
    return { path, kind: PAGES[path as keyof typeof PAGES], botId: null };
  const lead = /^\/company\/memory\/team\/(.+)$/.exec(path)?.[1];
  if (lead) return memberOf(lead) ? { path, kind: "company-memory-team", botId: null } : null;
  const thing = THING_PAGES.find(([pattern]) => pattern.test(path));
  if (thing) return { path, kind: thing[1], botId: null };
  const app = /^\/apps\/([^/]+)(?:\/(.+))?$/.exec(path);
  if (app) {
    const [, name = "", page = ""] = app;
    return name.length >= APP_NAME_MIN &&
      name.length <= APP_NAME_MAX &&
      APP_NAME_PATTERN.test(name) &&
      page.length <= APP_PATH_MAX &&
      APP_PATH.test(page)
      ? { path, kind: "app", botId: null }
      : null;
  }
  const group = /^\/groups\/([^/]+)$/.exec(path)?.[1];
  if (group) return GROUP_ID_PATTERN.test(group) ? { path, kind: "group", botId: null } : null;
  const bot = /^\/bots\/([^/]+)(?:\/([a-z]+)(\/[^/?#\s]+)?)?$/.exec(path);
  const botId = bot?.[1];
  const sub = bot?.[2] ?? "";
  if (!botId || !COMPANY_BOT_ID.test(botId)) return null;
  if (bot?.[3])
    return Object.hasOwn(BOT_THING_PAGES, sub)
      ? { path, kind: BOT_THING_PAGES[sub as keyof typeof BOT_THING_PAGES], botId }
      : null;
  if (!Object.hasOwn(BOT_PAGES, sub)) return null;
  return { path, kind: BOT_PAGES[sub as keyof typeof BOT_PAGES], botId };
}
