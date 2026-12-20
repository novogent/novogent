/** A connection Novogent offers by name: a server its maker hosts, added to a Bot by its address. */
export interface DirectoryConnection {
  name: string;
  url: string;
  /** `browser`: the person signs in on the service's own page; `none`: it works once added. */
  signIn: "browser" | "none";
}

const browser = (name: string, url: string): DirectoryConnection => ({
  name,
  url,
  signIn: "browser",
});
const open = (name: string, url: string): DirectoryConnection => ({ name, url, signIn: "none" });

/**
 * The connections the Connections page offers. Hermes keeps no list of servers since 1.0.0 (it
 * adds one by its address, `POST /api/mcp/servers`), so Novogent keeps its own: servers their
 * makers host, each reached with a sign-in on the maker's page or with nothing. The names match
 * what earlier Hermes releases called them, so a connection a Bot already has is recognized. Their
 * display names and descriptions live in `@novogent/core`'s `connectionName` and the
 * `connections.about` translations.
 */
export const CONNECTION_DIRECTORY: readonly DirectoryConnection[] = [
  browser("airtable", "https://mcp.airtable.com/mcp"),
  browser("algolia", "https://mcp.algolia.com/mcp"),
  open("alltrails", "https://www.alltrails.com/mcp"),
  browser("amplitude", "https://mcp.amplitude.com/mcp"),
  browser("atlassian", "https://mcp.atlassian.com/v1/mcp/authv2"),
  browser("attio", "https://mcp.attio.com/mcp"),
  open("aws-knowledge", "https://knowledge-mcp.global.api.aws"),
  browser("betterstack", "https://mcp.betterstack.com"),
  browser("buildkite", "https://mcp.buildkite.com/mcp"),
  browser("calendly", "https://mcp.calendly.com"),
  browser("canva", "https://mcp.canva.com/mcp"),
  browser("circleci", "https://mcp.circleci.com/v1/mcp"),
  browser("clickup", "https://mcp.clickup.com/mcp"),
  browser("close", "https://mcp.close.com/mcp"),
  browser("cloudflare", "https://mcp.cloudflare.com/mcp?codemode=false"),
  browser("cloudinary", "https://asset-management.mcp.cloudinary.com/mcp"),
  browser("comfy-cloud", "https://cloud.comfy.org/mcp"),
  open("context7", "https://mcp.context7.com/mcp"),
  browser("craft", "https://mcp.craft.do/my/mcp"),
  browser("datadog", "https://mcp.datadoghq.com/api/unstable/mcp-server/mcp"),
  open("deepwiki", "https://mcp.deepwiki.com/mcp"),
  browser("dropbox", "https://mcp.dropbox.com/mcp"),
  browser("figma", "https://mcp.figma.com/mcp"),
  browser("fireflies", "https://api.fireflies.ai/mcp"),
  browser("gamma", "https://mcp.gamma.app/mcp"),
  browser("gitlab", "https://gitlab.com/api/v4/mcp"),
  browser("globalping", "https://mcp.globalping.dev/mcp"),
  browser("grafana", "https://mcp.grafana.com/mcp"),
  browser("hugging_face", "https://huggingface.co/mcp"),
  browser("indeed", "https://mcp.indeed.com/claude/mcp"),
  browser("intercom", "https://mcp.intercom.com/mcp"),
  open("kiwi", "https://mcp.kiwi.com"),
  browser(
    "klaviyo",
    "https://mcp.klaviyo.com/mcp?core-tools-only=true&disable-tools-with-user-generated-content=true",
  ),
  browser("linear", "https://mcp.linear.app/mcp"),
  open("microsoft-learn", "https://learn.microsoft.com/api/mcp"),
  browser("miro", "https://mcp.miro.com/"),
  browser("mixpanel", "https://mcp.mixpanel.com/mcp"),
  browser("monday", "https://mcp.monday.com/mcp"),
  browser("motherduck", "https://api.motherduck.com/mcp"),
  browser("neon", "https://mcp.neon.tech/mcp"),
  browser("netlify", "https://netlify-mcp.netlify.app/mcp"),
  browser("notion", "https://mcp.notion.com/mcp"),
  browser("paypal", "https://mcp.paypal.com/sse"),
  browser("plaid", "https://api.dashboard.plaid.com/mcp/"),
  browser("postman", "https://mcp.postman.com/minimal"),
  browser("prisma-postgres", "https://mcp.prisma.io/mcp"),
  browser("railway", "https://mcp.railway.com"),
  browser("rentahuman", "https://rentahuman.ai/api/mcp"),
  browser("robinhood", "https://agent.robinhood.com/mcp/trading"),
  browser("semgrep", "https://mcp.semgrep.ai/mcp"),
  browser("sentry", "https://mcp.sentry.dev/mcp"),
  browser("square", "https://mcp.squareup.com/sse"),
  browser("strava", "https://mcp.strava.com/mcp"),
  browser("stripe", "https://mcp.stripe.com"),
  browser("supabase", "https://mcp.supabase.com/mcp"),
  browser("todoist", "https://ai.todoist.net/mcp"),
  open("trivago", "https://mcp.trivago.com/mcp"),
  browser("twelve-data", "https://mcp.twelvedata.com/mcp"),
  open("twilio-docs", "https://mcp.twilio.com/docs"),
  browser("vercel", "https://mcp.vercel.com"),
  browser("webflow", "https://mcp.webflow.com/mcp"),
  open("wolfram", "https://agenttools.wolfram.com/mcp"),
  browser("wordpress-com", "https://public-api.wordpress.com/wpcom/v2/mcp/v1"),
];

/** The directory's entry for a connection name, if Novogent offers it. */
export const directoryConnection = (name: string): DirectoryConnection | undefined =>
  CONNECTION_DIRECTORY.find((entry) => entry.name === name);
