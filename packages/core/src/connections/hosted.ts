import { foldText } from "@novogent/api/schemas/fold-text";
import type { HostedAccount, HostedApp, HostedTool } from "@novogent/api/schemas/hosted-apps";

/**
 * Apps most people look for, first. It only orders what Hermes lists: an app missing there never
 * shows, and any other follows by its name.
 */
const FIRST = ["gmail", "googlecalendar", "googledrive", "slack", "notion"];

const words = (text: string) => foldText(text).folded.split(/\s+/).filter(Boolean);

/** The apps that match what the person typed: the ones with an account first, then the best known. */
export function arrangeApps(
  apps: readonly HostedApp[],
  accounts: readonly HostedAccount[],
  query: string,
  locale: string,
): HostedApp[] {
  const wanted = words(query);
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const connected = new Set(accounts.map((account) => account.app));
  const rank = ({ slug }: HostedApp) => {
    if (connected.has(slug)) return -1;
    const place = FIRST.indexOf(slug);
    return place === -1 ? FIRST.length : place;
  };
  return apps
    .filter(({ name, slug, description }) => {
      const { folded } = foldText(`${name} ${slug} ${description}`);
      return wanted.every((word) => folded.includes(word));
    })
    .sort((a, b) => rank(a) - rank(b) || collator.compare(a.name, b.name));
}

/** Whose sign-in page an app opens: its maker's name where that is not the app's own. */
export const signInName = ({ slug, name }: HostedApp): string =>
  slug === "gmail" || slug.startsWith("google") ? "Google" : name;

/** A typed account name in the letters Hermes takes ("Work mail" is `work-mail`), or null. */
export function hostedAccountName(text: string): string | null {
  const name = foldText(text)
    .folded.replace(/[^a-z0-9]+/g, "-")
    .slice(0, 33)
    .replace(/^-|-$/g, "")
    .slice(0, 32)
    .replace(/-$/, "");
  return name || null;
}

/**
 * Whether an app's account already goes by this name; an unnamed one goes by its label. Hermes takes
 * a sign-in under such a name for that account and adds none. One never finished may start again.
 */
export const accountNameTaken = (accounts: readonly HostedAccount[], name: string): boolean =>
  accounts.some(
    (account) => (account.name ?? account.label) === name && account.state !== "waiting",
  );

/** An app's tools by what they do; what Hermes could not tell counts as a possible change. */
export function toolGroups(
  tools: readonly HostedTool[],
): { does: "read" | "change" | "delete" | "maybe"; tools: HostedTool[] }[] {
  const of = (does: HostedTool["does"]) => tools.filter((tool) => tool.does === does);
  return [
    { does: "read" as const, tools: of("read") },
    { does: "change" as const, tools: of("change") },
    { does: "delete" as const, tools: of("delete") },
    { does: "maybe" as const, tools: of("unclassified") },
  ].filter((group) => group.tools.length > 0);
}
