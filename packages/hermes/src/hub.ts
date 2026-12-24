import { HermesApi } from "./api";
import { TelegramSetups, WhatsAppLinks } from "./messaging";
import { AttachQueue } from "./attach-queue";
import { BotConnection, NoSuchBot, type BotConnectionOptions } from "./connection";
import { resolveHermesInstall, type HermesEnv, type HermesInstall } from "./install";
import { verifyHome, type DiscoveredHome, type DiscoveredProfile } from "./discovery";
import { profilesListSchema, type HermesProfile } from "./schemas";

/** Hermes's gateway rescans its profiles every 30 s when a change did not reach it. */
const RESCAN_MS = 45_000;
/** How long after a restart Hermes began the Bots' gateway may not answer. */
const RESTART_MS = 45_000;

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
  /** The one profile being renamed: its row as last verified, and the end of the rename. */
  private move: { known: DiscoveredProfile; to: string; done: Promise<void> } | null = null;
  private moves = 0;
  private restartingUntil = 0;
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
      // Attaching now would hold the directory Hermes is about to move.
      if (this.moving(profile)) throw new Error("The Bot is being renamed");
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

  private moving(profile: string): boolean {
    return this.move?.known.profile.name === profile || this.move?.to === profile;
  }

  /** Resolves once no rename of the profile runs; true when there was one to wait for. */
  async settled(profile: string): Promise<boolean> {
    if (!this.move || !this.moving(profile)) return false;
    await this.move.done;
    return true;
  }

  /**
   * Holds one Bot's connections back while `run` has Hermes rename its profile. Until `run` ends
   * and the gateway lists the new name, discovery lists the Bot under its old one, so the other
   * Bots go on working.
   */
  async rename(from: string, to: string, run: () => Promise<void>): Promise<void> {
    const known = (await this.discover()).profiles.find(({ profile }) => profile.name === from);
    if (!known) throw new NoSuchBot("No such profile to rename");
    if (this.move) throw new Error("Another Bot is being renamed");
    const { promise, resolve } = Promise.withResolvers<void>();
    this.move = { known, to, done: promise };
    this.moves += 1;
    this.retire(from);
    let name = from;
    try {
      await run();
      name = to;
    } finally {
      await this.listed(name, name === to ? from : to).catch(() => undefined);
      this.move = null;
      this.moves += 1;
      this.retire(from);
      resolve();
    }
  }

  /** The gateway serves a moved profile, or one whose move failed, only after its next rescan. */
  private async listed(name: string, gone: string): Promise<void> {
    for (const until = Date.now() + RESCAN_MS; Date.now() < until && !this.closed;) {
      const names = new Set((await this.list()).profiles.map((row) => row.name));
      if (names.has(name) && !names.has(gone)) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  /**
   * Hermes began a restart of its messaging, which is also the Bots' gateway. It goes away a moment
   * later, so until it is back a listing waits for it: what asked for the restart has succeeded.
   */
  restarting(): void {
    this.restartingUntil = Date.now() + RESTART_MS;
  }

  private async list() {
    for (;;) {
      try {
        return await this.bot("default").call(
          "profiles.list",
          { include_sessions: false },
          profilesListSchema,
        );
      } catch (error) {
        if (this.closed || Date.now() >= this.restartingUntil) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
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
    for (;;) {
      const { moves } = this;
      try {
        const home = await this.read(expectedNames);
        if (moves === this.moves) return home;
      } catch (error) {
        // A listing read across the start or end of a rename mixes both names; it is read again.
        if (moves === this.moves || this.closed) throw error;
      }
    }
  }

  private async read(expectedNames: readonly string[]): Promise<DiscoveredHome> {
    const { revision, move } = this;
    const listing = await this.list();
    const still = (name: string) => !move || (name !== move.known.profile.name && name !== move.to);
    const home = await verifyHome(
      this.install,
      { ...listing, profiles: listing.profiles.filter(({ name }) => still(name)) },
      expectedNames.filter(still),
    );
    if (move) home.profiles.push(move.known);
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
