import { HermesApi } from "./api";
import { AttachQueue } from "./attach-queue";
import { BotConnection, type BotConnectionOptions } from "./connection";
import { resolveHermesInstall, type HermesEnv, type HermesInstall } from "./install";
import { verifyHome, type DiscoveredHome } from "./discovery";
import { profilesListSchema, type HermesProfile } from "./schemas";

export interface HermesHubOptions extends Omit<
  BotConnectionOptions,
  "profile" | "install" | "attaches" | "listed"
> {
  install: HermesInstall;
}

/** One Hermes installation: one connection per Bot, created on first use. */
export class HermesHub {
  private readonly connections = new Map<string, BotConnection>();
  private readonly attaches = new AttachQueue();
  private apiHost: HermesApi | null = null;

  constructor(private readonly options: HermesHubOptions) {}

  static async fromEnv(
    env: HermesEnv,
    options: Omit<HermesHubOptions, "install"> = {},
  ): Promise<HermesHub> {
    return new HermesHub({ ...options, install: await resolveHermesInstall(env) });
  }

  get install(): HermesInstall {
    return this.options.install;
  }

  /** The company's working folder, the one every Bot's sessions open in; undefined without one. */
  get workspace(): string | undefined {
    return this.options.cwd;
  }

  bot(profile: string): BotConnection {
    let connection = this.connections.get(profile);
    if (!connection) {
      connection = new BotConnection({
        ...this.options,
        profile,
        attaches: this.attaches,
        listed: async (name) => (await this.listBots()).some((row) => row.name === name),
      });
      this.connections.set(profile, connection);
    }
    return connection;
  }

  /**
   * Puts `profile` ahead of the other Bots still waiting to attach, for a chat a person is opening:
   * the chat list attaches every Bot after a start, and this one should not wait behind them.
   */
  prefer(profile: string): void {
    this.attaches.prefer(profile);
  }

  /** The company Hermes's HTTP API, started on first use and owned by this hub. */
  get api(): HermesApi {
    this.apiHost ??= new HermesApi({
      install: this.options.install,
      log: this.options.log,
      filesRoot: this.options.cwd,
    });
    return this.apiHost;
  }

  /** Every Hermes profile is a Bot. Discovery runs on the default profile's gateway. */
  async listBots(): Promise<HermesProfile[]> {
    return (await this.discover()).profiles.map(({ profile }) => profile);
  }

  async discover(): Promise<DiscoveredHome> {
    const listing = await this.bot("default").call(
      "profiles.list",
      { include_sessions: true },
      profilesListSchema,
    );
    return verifyHome(this.install, listing);
  }

  /**
   * Detaches from the Bots' gateway, which Hermes keeps running for its turns, and stops the API
   * host; resolves once the host has ended.
   */
  async close(): Promise<void> {
    for (const connection of this.connections.values()) connection.close();
    this.connections.clear();
    const host = this.apiHost;
    this.apiHost = null;
    await host?.close();
  }
}
