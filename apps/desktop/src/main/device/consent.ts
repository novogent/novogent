import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { z } from "zod";

const answerSchema = z.strictObject({
  account: z.string(),
  bot: z.string(),
  allowed: z.boolean(),
});
const fileSchema = z.strictObject({
  /** The computer the file was written on, as a digest. */
  machine: z.string(),
  workspaces: z.array(
    z.strictObject({
      server: z.string(),
      computer: z.string().regex(/^[0-9a-f]{32}$/),
      answers: z.array(answerSchema),
    }),
  ),
});
type File = z.infer<typeof fileSchema>;
type Workspace = File["workspaces"][number];

/** Whose question an answer belongs to. A yes for one of them says nothing about another. */
export interface Asked {
  /** The workspace's address. */
  server: string;
  account: string;
  bot: string;
  computer: string;
}

/**
 * What the person answered for each Bot, in one file of the app's data folder that only their own
 * account can read. It holds addresses, account and Bot ids and the answers, and nothing of a chat.
 */
export class Consents {
  private readonly file: string;
  private readonly machine: string;
  private readonly warn: (line: string) => void;
  private readonly kept: File;

  /** `machine` names this computer: a file that another one wrote, in a copied folder, counts for nothing. */
  constructor(file: string, machine: string, warn: (line: string) => void) {
    this.file = file;
    this.machine = createHash("sha256").update(machine).digest("hex");
    this.warn = warn;
    this.kept = this.read() ?? { machine: this.machine, workspaces: [] };
  }

  /** The random name this computer has for the workspace at `server`, and for no other. */
  computer(server: string): string {
    return this.workspace(server).computer;
  }

  /** What the person answered; null when nobody asked them yet. */
  answer({ server, account, bot, computer }: Asked): boolean | null {
    const known = this.kept.workspaces.find(
      (each) => each.server === server && each.computer === computer,
    );
    const said = known?.answers.find((each) => each.account === account && each.bot === bot);
    return said?.allowed ?? null;
  }

  /** Every Bot this person answered about, in the order of their last answers. */
  answers({ server, account }: Pick<Asked, "server" | "account">): {
    bot: string;
    allowed: boolean;
  }[] {
    const known = this.kept.workspaces.find((each) => each.server === server);
    return (known?.answers ?? [])
      .filter((each) => each.account === account)
      .map(({ bot, allowed }) => ({ bot, allowed }));
  }

  set({ server, account, bot, computer }: Asked, allowed: boolean): void {
    const known = this.workspace(server);
    if (known.computer !== computer) return;
    known.answers = known.answers.filter((each) => each.account !== account || each.bot !== bot);
    known.answers.push({ account, bot, allowed });
    this.write();
  }

  /** Drops every yes of a workspace; a no stays, so its Bots do not ask again. */
  withdraw(server: string): void {
    const known = this.kept.workspaces.find((each) => each.server === server);
    if (!known?.answers.some((each) => each.allowed)) return;
    known.answers = known.answers.filter((each) => !each.allowed);
    this.write();
  }

  /** The workspace left the app, or moved to another address. */
  forget(server: string): void {
    const at = this.kept.workspaces.findIndex((each) => each.server === server);
    if (at === -1) return;
    this.kept.workspaces.splice(at, 1);
    this.write();
  }

  private workspace(server: string): Workspace {
    const known = this.kept.workspaces.find((each) => each.server === server);
    if (known) return known;
    const made = { server, computer: randomBytes(16).toString("hex"), answers: [] };
    this.kept.workspaces.push(made);
    this.write();
    return made;
  }

  private read(): File | null {
    try {
      // Others could have written an answer into a file that is open to them.
      if (process.platform !== "win32" && (statSync(this.file).mode & 0o077) !== 0) return null;
      const kept = fileSchema.parse(JSON.parse(readFileSync(this.file, "utf8")));
      return kept.machine === this.machine ? kept : null;
    } catch {
      return null;
    }
  }

  private write(): void {
    const temporary = `${this.file}.tmp`;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      rmSync(temporary, { force: true });
      writeFileSync(temporary, `${JSON.stringify(this.kept)}\n`, { mode: 0o600, flag: "wx" });
      renameSync(temporary, this.file);
    } catch {
      this.warn("device: the answers about Bots on this computer could not be saved");
      // A yes that was taken back must not return at the next start.
      try {
        rmSync(this.file, { force: true });
      } catch {
        // Nothing more can be done about a folder that takes no change.
      }
    }
  }
}

/** What the system calls this computer, or a new name at each start when it does not say. */
export function machineName(platform: NodeJS.Platform = process.platform): string {
  const run = (file: string, args: string[]) =>
    execFileSync(file, args, { encoding: "utf8", timeout: 5_000, windowsHide: true });
  try {
    const found =
      platform === "darwin"
        ? /"IOPlatformUUID" = "([^"]+)"/.exec(
            run("/usr/sbin/ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"]),
          )?.[1]
        : platform === "win32"
          ? /MachineGuid\s+REG_SZ\s+(\S+)/.exec(
              run("reg", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"]),
            )?.[1]
          : readFileSync("/etc/machine-id", "utf8").trim();
    if (found) return found;
  } catch {
    // Asking about each Bot again is what remains.
  }
  return randomBytes(16).toString("hex");
}
