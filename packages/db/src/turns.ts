import type { Client, InStatement, Transaction } from "@libsql/client";

/** How long a write waits for the one before it, so a write inside another's transaction still ends. */
const TURN_MS = 5_000;
/** How long SQLite itself waits for another process, such as an installer step, to let go. */
export const OTHER_PROCESS_MS = 2_000;

const READS = /^\s*(select|pragma|explain|vacuum)\b/i;
const reads = (statement: InStatement): boolean =>
  READS.test(typeof statement === "string" ? statement : statement.sql);

/**
 * Has one client's writes take turns. A client opens several connections, and SQLite refuses a write
 * at once while another holds the database; a refused statement then keeps its own lock, so commits
 * after it fail too. SQLite's own waiting would block this process, and with it the open transaction
 * it waits for, so that is left to other processes. Reads never wait here.
 */
export function takeTurns(client: Client): Client {
  let last: Promise<void> = Promise.resolve();
  /** Waits for the turn and answers what ends it. */
  const turn = async (): Promise<() => void> => {
    const before = last;
    let end = () => {};
    last = new Promise((resolve) => (end = resolve));
    let limit: NodeJS.Timeout | undefined;
    await Promise.race([
      before,
      new Promise<void>((resolve) => (limit = setTimeout(resolve, TURN_MS))),
    ]);
    clearTimeout(limit);
    return end;
  };
  const inTurn = async <T>(write: () => Promise<T>): Promise<T> => {
    const end = await turn();
    try {
      return await write();
    } finally {
      end();
    }
  };

  const execute = client.execute.bind(client) as (
    statement: InStatement,
    args?: unknown,
  ) => ReturnType<Client["execute"]>;
  const batch = client.batch.bind(client);
  const transaction = client.transaction.bind(client) as (mode?: unknown) => Promise<Transaction>;
  return Object.assign(client, {
    execute: (statement: InStatement, args?: unknown) =>
      reads(statement) ? execute(statement, args) : inTurn(() => execute(statement, args)),
    batch: (...input: Parameters<Client["batch"]>) => inTurn(() => batch(...input)),
    transaction: async (mode?: unknown) => {
      const end = await turn();
      const open = await transaction(mode).catch((error: unknown) => {
        end();
        throw error;
      });
      const commit = open.commit.bind(open);
      const rollback = open.rollback.bind(open);
      const close = open.close.bind(open);
      return Object.assign(open, {
        commit: () => commit().finally(end),
        rollback: () => rollback().finally(end),
        close: () => {
          close();
          end();
        },
      });
    },
  });
}
