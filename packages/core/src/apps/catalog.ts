import type { BotApp, CatalogApp } from "@novogent/api/schemas/apps";

/**
 * How each app writes its own name: the apps the server offers (`APP_DIRECTORY` in
 * `@novogent/api`) and ones a Bot may already have. An app missing here is shown from its name, so
 * nothing breaks; adding it here only fixes the capitals.
 */
const NAMES: Record<string, string> = {
  airtable: "Airtable",
  algolia: "Algolia",
  alltrails: "AllTrails",
  amplitude: "Amplitude",
  asana: "Asana",
  atlassian: "Jira and Confluence",
  attio: "Attio",
  "aws-knowledge": "AWS Knowledge",
  betterstack: "Better Stack",
  buildkite: "Buildkite",
  calendly: "Calendly",
  canva: "Canva",
  circleci: "CircleCI",
  clickup: "ClickUp",
  close: "Close",
  cloudflare: "Cloudflare",
  cloudinary: "Cloudinary",
  "comfy-cloud": "Comfy Cloud",
  context7: "Context7",
  craft: "Craft",
  datadog: "Datadog",
  deepwiki: "DeepWiki",
  dropbox: "Dropbox",
  figma: "Figma",
  fireflies: "Fireflies",
  gamma: "Gamma",
  gitlab: "GitLab",
  globalping: "Globalping",
  grafana: "Grafana",
  hugging_face: "Hugging Face",
  indeed: "Indeed",
  intercom: "Intercom",
  kiwi: "Kiwi.com",
  klaviyo: "Klaviyo",
  linear: "Linear",
  "microsoft-learn": "Microsoft Learn",
  miro: "Miro",
  mixpanel: "Mixpanel",
  monday: "monday.com",
  motherduck: "MotherDuck",
  "n8n-official": "n8n",
  neon: "Neon",
  netlify: "Netlify",
  notion: "Notion",
  paypal: "PayPal",
  plaid: "Plaid",
  postman: "Postman",
  "prisma-postgres": "Prisma Postgres",
  railway: "Railway",
  rentahuman: "RentAHuman",
  robinhood: "Robinhood",
  semgrep: "Semgrep",
  sentry: "Sentry",
  square: "Square",
  strava: "Strava",
  stripe: "Stripe",
  supabase: "Supabase",
  todoist: "Todoist",
  trivago: "trivago",
  "twelve-data": "Twelve Data",
  "twilio-docs": "Twilio Docs",
  "unreal-engine": "Unreal Engine",
  vercel: "Vercel",
  webflow: "Webflow",
  wolfram: "Wolfram|Alpha",
  "wordpress-com": "WordPress.com",
};

/** Everyday apps lead, roughly by how many people use them; developer tools follow by name. */
const EVERYDAY = [
  "notion",
  "todoist",
  "canva",
  "figma",
  "linear",
  "airtable",
  "calendly",
  "miro",
  "clickup",
  "monday",
  "atlassian",
  "gamma",
  "craft",
  "fireflies",
  "wordpress-com",
  "webflow",
  "dropbox",
  "intercom",
  "attio",
  "close",
  "klaviyo",
  "paypal",
  "square",
  "stripe",
  "robinhood",
  "twelve-data",
  "wolfram",
  "kiwi",
  "trivago",
  "alltrails",
  "strava",
  "comfy-cloud",
  "cloudinary",
  "indeed",
];

/** The name a person reads for an app. */
export function appName(name: string): string {
  const known = NAMES[name];
  if (known) return known;
  const words = name.replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
}

/** The letter on an app's neutral mark; Novogent bundles no third-party logo. */
export function appInitial(name: string): string {
  const letter = appName(name).match(/[\p{L}\p{N}]/u)?.[0];
  return letter ? letter.toUpperCase() : "?";
}

/** An app Novogent offers, with its description in the person's language. */
export type DescribedApp = CatalogApp & { description: string };

export interface ArrangedApps {
  /** The apps the Bot has, by name. */
  connected: BotApp[];
  /** Offered apps the Bot does not have yet, everyday ones in their order. */
  everyday: DescribedApp[];
  developer: DescribedApp[];
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en");

/** Splits the catalog for the Apps page and filters it by what the person typed. */
export function arrangeApps(
  catalog: DescribedApp[],
  own: BotApp[],
  query = "",
  locale = "en",
): ArrangedApps {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = (name: string, description = "") => {
    const text = fold(`${appName(name)} ${name} ${description}`);
    return words.every((word) => text.includes(word));
  };
  const has = new Set(own.map((app) => app.name));
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const byName = (a: { name: string }, b: { name: string }) =>
    collator.compare(appName(a.name), appName(b.name));
  const rank = (name: string) => EVERYDAY.indexOf(name);
  const open = catalog.filter((app) => !has.has(app.name) && matches(app.name, app.description));
  return {
    connected: own.filter((app) => matches(app.name)).sort(byName),
    everyday: open.filter((app) => rank(app.name) >= 0).sort((a, b) => rank(a.name) - rank(b.name)),
    developer: open.filter((app) => rank(app.name) < 0).sort(byName),
  };
}

/** A name for an app added by its address: lowercase letters, digits and dashes, from its host. */
export function nameFromAddress(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^(www|mcp|api)\./, "");
    const base = host.split(".").slice(0, -1).join("-") || host;
    return (
      base
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "app"
    );
  } catch {
    return "";
  }
}
