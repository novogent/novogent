import { HermesApi } from "./api";
import { TelegramSetups, WhatsAppLinks } from "./messaging";
import { AttachQueue } from "./attach-queue";
import { BotConnection, type BotConnectionOptions } from "./connection";
import { resolveHermesInstall, type HermesEnv, type HermesInstall } from "./install";
import { verifyHome, type DiscoveredHome } from "./discovery";
import { profilesListSchema, type HermesProfile } from "./schemas";

export interface HermesHubOptions extends Omit<
  BotConnectionOptions,
  "profile" | "install" | "attaches" | "listed" | "confirmProof"
> {
  install: HermesInstall;
}

/** One Hermes installation: one connection per Bot, created on first use. */
export class HermesHub {
  readonly channelSetups = {
    telegram: new TelegramSetups(this),
    whatsapp: new WhatsAppLinks(this),
  };
  private readonly connections = new Map<string, BotConnection>();
  private proofs = new Map<string, string>();
  private closed = false;
  private revision = 0;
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
    if (this.closed) throw new Error("The Hermes installation is closed");
    let connection = this.connections.get(profile);
    if (!connection) {
      connection = new BotConnection({
        ...this.options,
        profile,
        attaches: this.attaches,
        confirmProof: (proof) => {
          const known = this.proofs.get(profile);
          if (known !== undefined) return known === proof;
          this.proofs.set(profile, proof);
          return true;
        },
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

  /** Check ownership without opening a new connection for a retired name. */
  isCurrent(bot: BotConnection): boolean {
    return this.connections.get(bot.profile) === bot;
  }

  /** Break retained references before the profile name can be used again. */
  retire(profile: string): void {
    const connection = this.connections.get(profile);
    this.connections.delete(profile);
    this.proofs.delete(profile);
    this.channelSetups.telegram.cancel(profile);
    this.channelSetups.whatsapp.cancel(profile);
    this.revision += 1;
    connection?.retire();
  }

  /** The company Hermes's HTTP API, started on first use and owned by this hub. */
  get api(): HermesApi {
    if (this.closed) throw new Error("The Hermes installation is closed");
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

  async discover(
    expectedNames: readonly string[] = [...this.proofs.keys()],
  ): Promise<DiscoveredHome> {
    const revision = this.revision;
    const listing = await this.bot("default").call(
      "profiles.list",
      { include_sessions: false },
      profilesListSchema,
    );
    const home = await verifyHome(this.install, listing, expectedNames);
    if (this.closed || revision !== this.revision) throw new Error("Superseded Hermes discovery");
    const proofs = new Map(home.profiles.map(({ profile, proof }) => [profile.name, proof]));
    for (const [name, before] of this.proofs) {
      if (before !== proofs.get(name)) this.retire(name);
    }
    this.proofs = proofs;
    return home;
  }

  /**
   * Detaches from the Bots' gateway, which Hermes keeps running for its turns, and stops the API
   * host; resolves once the host has ended.
   */
  async close(): Promise<void> {
    this.closed = true;
    this.channelSetups.telegram.close();
    this.channelSetups.whatsapp.close();
    for (const connection of this.connections.values()) connection.retire();
    this.connections.clear();
    const host = this.apiHost;
    this.apiHost = null;
    await host?.close();
  }
}
