import type { Session } from "@novogent/auth";
import type { Database } from "@novogent/db";
import type { HermesHub } from "@novogent/hermes";

import type { Run } from "./company/callbacks";
import type { CompanyHermes } from "./company/installations";
import type { DataFolder } from "./schemas/access";
import type { Workspace, WorkspaceStep } from "./schemas/workspaces";

export interface WorkspaceManager {
  list(): Workspace[];
  /** `at` hears each step as it starts. */
  create(name: string, at: (step: WorkspaceStep) => void): Promise<Workspace>;
  open(id: string): Promise<string | null>;
}

/** A person with an account, as a sign-in session carries them. */
export type Person = Session["user"];

/** A Bot's call through the plugin's channel, with the person whose message started its turn. */
export interface BotCaller {
  /** Company ID resolved from the caller's authenticated home and profile. */
  profile: string;
  /** Null for a turn no person started: a routine, a card, another Bot or a messaging app. */
  person: Person | null;
  /** The Hermes session the call comes from, for what belongs to that conversation. */
  session?: string | null;
  /** The routine or card whose run makes the call, as Hermes named it. */
  run?: Run | null;
  /** The secret fields of this call's input the Bot filled from files with values it made itself. */
  handed?: readonly string[];
  /**
   * The account a routine's run or a card's worker acts for, or, `shared`, the writer of a message in
   * a conversation other people read too; absent in any other turn. `outside` marks work whose words
   * somebody outside may have written: a routine a webhook starts, and what such work started.
   */
  work?: { userId: string; shared?: true; outside?: true };
  /**
   * The Bots such work came through: those whose question the turn answers, the first that asked
   * leading, or the Bot that handed the card over.
   */
  line?: readonly string[];
}

export type Context = {
  session: Session | null;
  /** Only a direct request to the installation's first workspace may provision another. */
  workspaces?: WorkspaceManager;
  /** Set only for a Bot's call; `session` is then null. */
  bot?: BotCaller;
  db: Database;
  /** Present on the company server. Offline template tools only have the local hub. */
  installations?: CompanyHermes;
  /** Resolve the target Bot's verified home, or the primary for installation operations. */
  hermes: (botId?: string) => Promise<HermesHub>;
  /** The web origins this installation serves people on (its own address, the tunnel domain). */
  trustedOrigins: readonly string[];
  /** Whether the first account's sign-up needs the installation's owner code; absent means no. */
  ownerCodeRequired?: boolean;
  /** The loopback port Hermes's webhook listener takes when it is first turned on; absent means 5735. */
  hookPort?: number;
  /** The port this server listens on; absent means 5731. */
  serverPort?: number;
  /**
   * The installation folder `novogent serve` runs from; absent in development. A container's has no
   * installation in it (`install.json`), only the database and secrets.
   */
  installation?: string;
  /** Where a container keeps the installation folder; absent outside a container. */
  dataFolder?: DataFolder;
  /** Only this workspace's recent lines when several companies share the service journal. */
  recentLog?: () => string[] | undefined;
  /** The folder of ready-made templates; absent means the repository's own (`templates/`). */
  templatesDir?: string;
  /** The key an app's frame address is signed with (ADR-028); otherwise made per database. */
  frameKey?: Buffer;
};

/** Everything a procedure's context holds besides who calls it, as the server builds it. */
export type ServerContext = Omit<Context, "session" | "bot">;
