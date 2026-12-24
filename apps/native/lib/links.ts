import { isAllowedOrigin } from "@novogent/core/server-address";

import type { Path } from "./go";
import { invitationIn, keepInvitation } from "./invitation";
import { chooseWorkspace, workspaceAt } from "./workspaces";

const MAX_LINK = 2048;
const PROBE = "https://novogent.invalid";
/** What only a browser shows: it approves another device's sign-in or ends a connection's. */
const NOT_BY_LINK = new Set(["api", "connection-return", "device", "link", "rpc"]);

/** The app's page a link names, or null for an address that is no page of Novogent. */
export function linkedPage(path: string): Path | null {
  if (!path.startsWith("/") || path.startsWith("//") || /[\\\p{Cc}]/u.test(path)) return null;
  if (!URL.canParse(path, PROBE)) return null;
  const url = new URL(path, PROBE);
  if (url.origin !== PROBE || url.pathname.startsWith("//")) return null;
  const [first = ""] = url.pathname.split("/").filter(Boolean);
  if (NOT_BY_LINK.has(first.toLowerCase())) return null;
  return `/${url.pathname.slice(1)}${url.search}`;
}

/** The workspace a link belongs to, when it names one, and the page in it. */
function readLink(link: string): { server: string | null; page: Path | null } | null {
  if (link.length > MAX_LINK || !URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.username || url.password) return null;
  if (url.protocol === "https:" || url.protocol === "http:")
    return isAllowedOrigin(url.origin)
      ? { server: url.origin, page: linkedPage(`${url.pathname}${url.search}`) }
      : null;
  if (url.protocol !== "novogent:") return null;
  const servers = url.searchParams.getAll("server");
  const [server = null] = servers;
  if (servers.length > 1 || (server !== null && !isAllowedOrigin(server))) return null;
  url.searchParams.delete("server");
  const search = url.searchParams.toString();
  // `novogent://bots/<id>` has the host "bots", and `novogent:///bots/<id>` has none.
  const path = `/${url.host}${url.pathname}`.replace(/^\/\//, "/");
  return {
    server,
    page: url.host === "connect" ? "/" : linkedPage(`${path}${search ? `?${search}` : ""}`),
  };
}

/**
 * Where a link from outside the app leads. One of the workspace that is open, or of none in
 * particular, is its page. One of another workspace goes through `/link`, which opens that workspace
 * first or says why it cannot. No link signs anyone in or out.
 */
export function pathOfLink(link: string, starting: boolean): string {
  // Pairing asks for a press on a page of its own, and the phone's development build opens itself.
  if (link.startsWith("/") || /^novogent:\/\/(pair\?|expo-development-client)/.test(link))
    return link;
  const read = readLink(link);
  if (!read) return "/";
  const { server } = read;
  if (server === null) return read.page ?? "/";
  const { workspace, open } = workspaceAt(server);
  const invited = workspace && !workspace.person ? invitationIn(link) : undefined;
  if (workspace && invited) keepInvitation(workspace.id, invited);
  const page = !read.page || /^\/login\b/.test(read.page) ? "/" : read.page;
  if (workspace && workspace.id === open) return page;
  // Nothing of another workspace is on the screen yet.
  if (workspace && starting) {
    chooseWorkspace(workspace.id);
    return page;
  }
  return `/link?${new URLSearchParams({ server, to: page }).toString()}`;
}
